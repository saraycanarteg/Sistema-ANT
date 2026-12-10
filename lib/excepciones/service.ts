import { randomUUID } from "node:crypto";
import { and, desc, eq, gt, lt, or } from "drizzle-orm";
import { z } from "zod";
import { audit } from "@/lib/audit";
import { ErrorDominio, type Excepcion, hoy, TipoExcepcion } from "@/lib/contracts";
import { db } from "@/lib/db";
import { excepcionesTabla } from "@/lib/identity/schema";

const EXCEPCION_TTL_MS = 24 * 3_600_000;
const APROBACIONES_REQUERIDAS = 2;

export const CrearExcepcionSchema = z.object({
  tipo: TipoExcepcion,
  tramiteId: z.string().trim().min(1).nullable().optional(),
  motivo: z.string().trim().min(10, "El motivo debe tener al menos 10 caracteres"),
});
export type CrearExcepcionInput = z.infer<typeof CrearExcepcionSchema>;

export const AprobarExcepcionSchema = z
  .object({
    decision: z.enum(["aprobar", "rechazar"]).default("aprobar"),
  })
  .default({ decision: "aprobar" });

export const RevisarExcepcionSchema = z.object({
  observacion: z
    .string()
    .trim()
    .min(5, "La observación de auditoría debe tener al menos 5 caracteres")
    .max(500),
});

export interface ExcepcionConAuditoria extends Excepcion {
  revisadaPor: string | null;
  revisadaEn: string | null;
  observacionAuditoria: string | null;
}

function mapExcepcion(row: typeof excepcionesTabla.$inferSelect): ExcepcionConAuditoria {
  return {
    id: row.id,
    tipo: row.tipo as Excepcion["tipo"],
    tramiteId: row.tramiteId,
    motivo: row.motivo,
    solicitanteId: row.solicitanteId,
    aprobadores: row.aprobadores,
    estado: row.estado as Excepcion["estado"],
    venceEn: row.venceEn.toISOString(),
    revisadaPor: row.revisadaPor ?? null,
    revisadaEn: row.revisadaEn ? row.revisadaEn.toISOString() : null,
    observacionAuditoria: row.observacionAuditoria ?? null,
  };
}

async function vencerPendientesExpiradas(ahora: Date): Promise<void> {
  await db
    .update(excepcionesTabla)
    .set({ estado: "vencida" })
    .where(and(eq(excepcionesTabla.estado, "pendiente"), lt(excepcionesTabla.venceEn, ahora)));
}

export async function crearExcepcion(i: {
  tipo: Excepcion["tipo"];
  tramiteId?: string | null;
  motivo: string;
  solicitanteId: string;
}): Promise<Excepcion> {
  const validado = CrearExcepcionSchema.parse({
    tipo: i.tipo,
    tramiteId: i.tramiteId ?? null,
    motivo: i.motivo,
  });

  const ahora = hoy();
  const venceEn = new Date(ahora.getTime() + EXCEPCION_TTL_MS);
  const id = randomUUID();

  const [creada] = await db
    .insert(excepcionesTabla)
    .values({
      id,
      tipo: validado.tipo,
      tramiteId: validado.tramiteId ?? null,
      motivo: validado.motivo,
      solicitanteId: i.solicitanteId,
      aprobadores: [],
      estado: "pendiente",
      creadaEn: ahora,
      venceEn,
    })
    .returning();

  await audit.emit({
    tramiteId: validado.tramiteId ?? undefined,
    tipo: "excepcion.creada",
    actor: i.solicitanteId,
    datos: { excepcionId: id, tipo: validado.tipo },
  });

  return mapExcepcion(creada);
}

export async function listarExcepciones(): Promise<ExcepcionConAuditoria[]> {
  await vencerPendientesExpiradas(hoy());
  const rows = await db
    .select()
    .from(excepcionesTabla)
    .orderBy(desc(excepcionesTabla.creadaEn));
  return rows.map(mapExcepcion);
}

export async function resolverExcepcion(
  id: string,
  aprobadorId: string,
  decision: "aprobar" | "rechazar" = "aprobar",
): Promise<Excepcion> {
  const [actual] = await db
    .select()
    .from(excepcionesTabla)
    .where(eq(excepcionesTabla.id, id))
    .limit(1);

  if (!actual) {
    throw new ErrorDominio("RECURSO_NO_ENCONTRADO", "Excepción no encontrada");
  }

  const ahora = hoy();
  if (actual.estado === "pendiente" && ahora > actual.venceEn) {
    await db
      .update(excepcionesTabla)
      .set({ estado: "vencida" })
      .where(eq(excepcionesTabla.id, id));
    throw new ErrorDominio(
      "TRANSICION_INVALIDA",
      "La excepción venció tras superar las 24 horas de vigencia",
    );
  }

  if (actual.estado !== "pendiente") {
    throw new ErrorDominio(
      "TRANSICION_INVALIDA",
      `La excepción ya se encuentra en estado ${actual.estado}`,
    );
  }

  if (actual.solicitanteId === aprobadorId) {
    await audit.emit({
      tramiteId: actual.tramiteId ?? undefined,
      tipo: "excepcion.autoaprobacion_bloqueada",
      actor: aprobadorId,
      datos: { excepcionId: id, tipo: actual.tipo },
    });
    throw new ErrorDominio(
      "AUTOAPROBACION_PROHIBIDA",
      "Quien solicita la excepción no puede aprobarla ni resolverla",
    );
  }

  if (decision === "rechazar") {
    const [rechazada] = await db
      .update(excepcionesTabla)
      .set({ estado: "rechazada" })
      .where(eq(excepcionesTabla.id, id))
      .returning();

    await audit.emit({
      tramiteId: actual.tramiteId ?? undefined,
      tipo: "excepcion.rechazada",
      actor: aprobadorId,
      datos: { excepcionId: id, tipo: actual.tipo },
    });

    return mapExcepcion(rechazada);
  }

  if (actual.aprobadores.includes(aprobadorId)) {
    await audit.emit({
      tramiteId: actual.tramiteId ?? undefined,
      tipo: "excepcion.aprobacion_duplicada_bloqueada",
      actor: aprobadorId,
      datos: { excepcionId: id, tipo: actual.tipo },
    });
    throw new ErrorDominio(
      "AUTOAPROBACION_PROHIBIDA",
      "Este supervisor ya aprobó la excepción; se requiere un segundo supervisor distinto",
    );
  }

  const nuevosAprobadores = [...actual.aprobadores, aprobadorId];
  const completada = nuevosAprobadores.length >= APROBACIONES_REQUERIDAS;
  const nuevoEstado = completada ? "aprobada" : "pendiente";

  const [actualizada] = await db
    .update(excepcionesTabla)
    .set({
      aprobadores: nuevosAprobadores,
      estado: nuevoEstado,
    })
    .where(eq(excepcionesTabla.id, id))
    .returning();

  await audit.emit({
    tramiteId: actual.tramiteId ?? undefined,
    tipo: completada ? "excepcion.aprobada" : "excepcion.aprobacion_parcial",
    actor: aprobadorId,
    datos: {
      excepcionId: id,
      tipo: actual.tipo,
      aprobaciones: nuevosAprobadores.length,
    },
  });

  return mapExcepcion(actualizada);
}

export async function estaExcepcionAprobada(
  id: string,
  tipo: Excepcion["tipo"],
): Promise<boolean> {
  const ahora = hoy();
  const rows = await db
    .select()
    .from(excepcionesTabla)
    .where(
      and(
        or(eq(excepcionesTabla.id, id), eq(excepcionesTabla.tramiteId, id)),
        eq(excepcionesTabla.tipo, tipo),
        eq(excepcionesTabla.estado, "aprobada"),
        gt(excepcionesTabla.venceEn, ahora),
      ),
    )
    .limit(1);

  const encontrada = rows[0];
  if (!encontrada) return false;
  return encontrada.aprobadores.length >= APROBACIONES_REQUERIDAS;
}

export async function revisarExcepcionAuditor(
  id: string,
  auditorId: string,
  observacion: string,
): Promise<ExcepcionConAuditoria> {
  const { observacion: obsLimpia } = RevisarExcepcionSchema.parse({ observacion });
  const [actual] = await db
    .select()
    .from(excepcionesTabla)
    .where(eq(excepcionesTabla.id, id))
    .limit(1);

  if (!actual) {
    throw new ErrorDominio("RECURSO_NO_ENCONTRADO", "Excepción no encontrada");
  }
  if (actual.estado !== "aprobada") {
    throw new ErrorDominio(
      "TRANSICION_INVALIDA",
      "Solo se pueden revisar en auditoría las excepciones aprobadas (2/2)",
    );
  }
  if (actual.revisadaPor !== null) {
    throw new ErrorDominio("TRANSICION_INVALIDA", "Esta excepción ya cuenta con revisión de auditoría");
  }
  if (actual.solicitanteId === auditorId || actual.aprobadores.includes(auditorId)) {
    throw new ErrorDominio(
      "SEGREGACION_FUNCIONES_VIOLADA",
      "La revisión posterior debe realizarla un auditor independiente de solicitante y aprobadores",
    );
  }

  const ahora = hoy();
  const dentroDePlazo24h = ahora.getTime() - actual.creadaEn.getTime() <= EXCEPCION_TTL_MS;

  const [actualizada] = await db
    .update(excepcionesTabla)
    .set({
      revisadaPor: auditorId,
      revisadaEn: ahora,
      observacionAuditoria: obsLimpia,
    })
    .where(eq(excepcionesTabla.id, id))
    .returning();

  await audit.emit({
    tramiteId: actual.tramiteId ?? undefined,
    tipo: "excepcion.revisada_auditor",
    actor: auditorId,
    datos: {
      excepcionId: id,
      tipo: actual.tipo,
      dentroDePlazo24h,
    },
  });

  return mapExcepcion(actualizada);
}
