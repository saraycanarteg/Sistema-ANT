import { randomUUID } from "node:crypto";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { audit } from "@/lib/audit";
import {
  ErrorDominio,
  type EstadoTramite,
  type FilaDia,
  hoy,
  hoyISO,
  Placa,
  type ResultadoRTV,
  SEDES,
} from "@/lib/contracts";
import { db } from "@/lib/db";
import { excepciones } from "@/lib/excepciones";
import { tramites } from "@/lib/tramites";
import { turnos } from "@/lib/turnos";
import { atencionesRtv, resultadosRtv } from "./schema";
import type { AtencionRtvDto } from "./types";

export type { AtencionRtvDto };

const SEDE_IDS = new Set(SEDES.map((s) => s.id));
const HORA_APERTURA_SEDE = 7;
const HORA_CIERRE_SEDE = 18;
const FORMATEADOR_HORA_EC = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Guayaquil",
  hour: "numeric",
  hour12: false,
});

export function horaLocalEcuador(fecha: Date): number {
  const hora = Number(FORMATEADOR_HORA_EC.format(fecha));
  return hora === 24 ? 0 : hora;
}

export function esHorarioLaboralRtv(fecha: Date): boolean {
  const hora = horaLocalEcuador(fecha);
  return hora >= HORA_APERTURA_SEDE && hora < HORA_CIERRE_SEDE;
}

async function validarHorarioAtencionRtv(
  tramiteId: string,
  operadorId: string,
  ahora: Date,
): Promise<void> {
  const exigir = process.env.RTV_EXIGIR_HORARIO === "true" || !process.env.DEMO_FECHA;
  if (!exigir || esHorarioLaboralRtv(ahora)) return;

  const autorizada = await excepciones.estaAprobada(tramiteId, "atencion_fuera_horario");
  if (autorizada) return;

  await audit.emit({
    tramiteId,
    tipo: "rtv.fuera_de_horario_bloqueada",
    actor: operadorId,
    datos: { horaLocal: horaLocalEcuador(ahora) },
  });
  throw new ErrorDominio(
    "BLOQUEO_VIGENTE",
    "Atención RTV fuera de horario de sede (07:00–18:00). Requiere excepción aprobada de atención fuera de horario.",
  );
}

export const CheckinRtvSchema = z.object({
  token: z.string().trim().min(1, "Token QR requerido"),
  placa: z.preprocess(
    (v) => (typeof v === "string" ? v.trim().toUpperCase() : v),
    Placa,
  ),
  sedeId: z
    .string()
    .trim()
    .refine((id) => SEDE_IDS.has(id), "Sede no válida")
    .optional(),
});
export type CheckinRtvInput = z.infer<typeof CheckinRtvSchema>;

export const FechaQuerySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Formato de fecha inválido (YYYY-MM-DD)");

type ResultadoSimulado = {
  resultado: "aprobada" | "condicionada" | "rechazada";
  defectos: string[];
};

const ESTADO_POR_RESULTADO: Record<ResultadoSimulado["resultado"], EstadoTramite> = {
  aprobada: "rtv_aprobada",
  condicionada: "rtv_condicionada",
  rechazada: "rtv_rechazada",
};

function simularEquipoRtv(placa: string, reRevision: boolean): ResultadoSimulado {
  const normalizada = placa.trim().toUpperCase();
  if (normalizada === "PDF-6006") {
    if (reRevision) {
      return { resultado: "aprobada", defectos: [] };
    }
    return {
      resultado: "condicionada",
      defectos: [
        "Desalineación de luces delanteras (haz bajo)",
        "Labrado insuficiente en neumático trasero derecho (< 1.6 mm)",
      ],
    };
  }
  if (normalizada === "PDK-1205") {
    return {
      resultado: "rechazada",
      defectos: [
        "Fuga severa en circuito hidráulico de frenos",
        "Emisiones de CO fuera del límite permitido (NTE INEN 2204)",
      ],
    };
  }
  return { resultado: "aprobada", defectos: [] };
}

function mapAtencionDto(row: typeof atencionesRtv.$inferSelect): AtencionRtvDto {
  return {
    turnoId: row.turnoId,
    tramiteId: row.tramiteId,
    placa: row.placa,
    sedeId: row.sedeId,
    fecha: row.fecha,
    estado: row.estado,
    resultado: row.resultado as AtencionRtvDto["resultado"],
    defectos: row.defectos,
    operadorId: row.operadorId,
    reRevision: row.reRevision,
    reRevisionesUsadas: row.reRevisionesUsadas,
    en: row.actualizadoEn.toISOString(),
  };
}

export async function checkinRtv(
  input: CheckinRtvInput,
  operadorId: string,
): Promise<AtencionRtvDto> {
  const { turnoId, tramiteId } = await turnos.consumirQR(
    input.token,
    input.placa,
    "rtv",
    operadorId,
  );

  const existente = await db
    .select()
    .from(atencionesRtv)
    .where(eq(atencionesRtv.turnoId, turnoId))
    .limit(1);
  if (existente.length > 0) {
    throw new ErrorDominio("TOKEN_INVALIDO_O_CONSUMIDO", "Este turno ya registró check-in en RTV");
  }

  const tramite = await tramites.get(tramiteId);
  if (tramite && tramite.placa !== input.placa) {
    throw new ErrorDominio(
      "VALIDACION_INVALIDA",
      "La placa verificada no coincide con la del trámite asociado al turno",
    );
  }

  const ahora = hoy();
  await validarHorarioAtencionRtv(tramiteId, operadorId, ahora);

  await tramites.setEstado(tramiteId, "rtv_en_curso", operadorId);

  const sedeId = input.sedeId ?? "quito-norte";

  const [creada] = await db
    .insert(atencionesRtv)
    .values({
      turnoId,
      tramiteId,
      placa: input.placa,
      sedeId,
      fecha: hoyISO(),
      estado: "rtv_en_curso",
      resultado: null,
      defectos: [],
      operadorId,
      reRevision: false,
      reRevisionesUsadas: 0,
      creadoEn: ahora,
      actualizadoEn: ahora,
    })
    .returning();

  await audit.emit({
    tramiteId,
    tipo: "rtv.checkin",
    actor: operadorId,
    datos: { turnoId, sedeId },
  });

  return mapAtencionDto(creada);
}

export async function recibirResultadoRtv(
  turnoId: string,
  operadorId: string,
): Promise<ResultadoRTV> {
  const [atencion] = await db
    .select()
    .from(atencionesRtv)
    .where(eq(atencionesRtv.turnoId, turnoId))
    .limit(1);

  if (!atencion) {
    throw new ErrorDominio("RECURSO_NO_ENCONTRADO", "Atención RTV no encontrada");
  }
  if (atencion.estado !== "rtv_en_curso") {
    throw new ErrorDominio(
      "TRANSICION_INVALIDA",
      `No se puede recibir resultado cuando la atención está en estado ${atencion.estado}`,
    );
  }

  const simulado = simularEquipoRtv(atencion.placa, atencion.reRevision);
  const nuevoEstado = ESTADO_POR_RESULTADO[simulado.resultado];

  await tramites.setEstado(atencion.tramiteId, nuevoEstado, operadorId);

  const ahora = hoy();
  await db
    .update(atencionesRtv)
    .set({
      estado: nuevoEstado,
      resultado: simulado.resultado,
      defectos: simulado.defectos,
      operadorId,
      actualizadoEn: ahora,
    })
    .where(eq(atencionesRtv.turnoId, turnoId));

  await db.insert(resultadosRtv).values({
    id: randomUUID(),
    turnoId,
    tramiteId: atencion.tramiteId,
    resultado: simulado.resultado,
    defectos: simulado.defectos,
    operadorId,
    reRevision: atencion.reRevision,
    en: ahora,
  });

  await audit.emit({
    tramiteId: atencion.tramiteId,
    tipo: "rtv.resultado",
    actor: operadorId,
    datos: {
      turnoId,
      resultado: simulado.resultado,
      reRevision: atencion.reRevision,
      cantidadDefectos: simulado.defectos.length,
    },
  });

  return {
    turnoId,
    tramiteId: atencion.tramiteId,
    resultado: simulado.resultado,
    defectos: simulado.defectos,
    operadorId,
    reRevision: atencion.reRevision,
    en: ahora.toISOString(),
  };
}

export async function iniciarReRevisionRtv(
  turnoId: string,
  operadorId: string,
): Promise<AtencionRtvDto> {
  const [atencion] = await db
    .select()
    .from(atencionesRtv)
    .where(eq(atencionesRtv.turnoId, turnoId))
    .limit(1);

  if (!atencion) {
    throw new ErrorDominio("RECURSO_NO_ENCONTRADO", "Atención RTV no encontrada");
  }
  if (atencion.estado !== "rtv_condicionada") {
    throw new ErrorDominio(
      "TRANSICION_INVALIDA",
      "Solo una RTV condicionada puede iniciar re-revisión",
    );
  }
  if (atencion.reRevisionesUsadas >= 1) {
    throw new ErrorDominio(
      "TRANSICION_INVALIDA",
      "La re-revisión sin pago ya fue utilizada una vez para este trámite",
    );
  }

  await tramites.setEstado(
    atencion.tramiteId,
    "rtv_en_curso",
    operadorId,
    "Re-revisión RTV sin nuevo pago",
  );

  const ahora = hoy();
  const [actualizada] = await db
    .update(atencionesRtv)
    .set({
      estado: "rtv_en_curso",
      reRevision: true,
      reRevisionesUsadas: atencion.reRevisionesUsadas + 1,
      operadorId,
      actualizadoEn: ahora,
    })
    .where(eq(atencionesRtv.turnoId, turnoId))
    .returning();

  await audit.emit({
    tramiteId: atencion.tramiteId,
    tipo: "rtv.re_revision",
    actor: operadorId,
    datos: { turnoId },
  });

  return mapAtencionDto(actualizada);
}

export async function obtenerResultadoDeTramite(tramiteId: string): Promise<ResultadoRTV | null> {
  const [row] = await db
    .select()
    .from(resultadosRtv)
    .where(eq(resultadosRtv.tramiteId, tramiteId))
    .orderBy(desc(resultadosRtv.seq))
    .limit(1);

  if (!row) return null;
  return {
    turnoId: row.turnoId,
    tramiteId: row.tramiteId,
    resultado: row.resultado as ResultadoRTV["resultado"],
    defectos: row.defectos,
    operadorId: row.operadorId,
    reRevision: row.reRevision,
    en: row.en.toISOString(),
  };
}

export async function listarFilasDelDia(fecha: string): Promise<FilaDia[]> {
  const rows = await db
    .select()
    .from(atencionesRtv)
    .where(eq(atencionesRtv.fecha, fecha))
    .orderBy(desc(atencionesRtv.creadoEn));

  return rows.map((row) => ({
    tramiteId: row.tramiteId,
    turnoId: row.turnoId,
    sedeId: row.sedeId,
    en: row.actualizadoEn.toISOString(),
    estado: row.estado,
  }));
}

export async function listarAtencionesDelDia(fecha: string): Promise<AtencionRtvDto[]> {
  const rows = await db
    .select()
    .from(atencionesRtv)
    .where(eq(atencionesRtv.fecha, fecha))
    .orderBy(desc(atencionesRtv.creadoEn));

  return rows.map(mapAtencionDto);
}
