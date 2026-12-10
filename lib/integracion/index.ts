import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, gte, lt, sql } from "drizzle-orm";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { conectar } from "@/lib/servicios";
import {
  ErrorDominio,
  hoy,
  type Matricula,
  type PuertoIntegracion,
  type Tramite,
} from "@/lib/contracts";
import { tramites } from "@/lib/tramites";
import { matriculas, outboxIntegracion } from "./schema";

const g = globalThis as unknown as { __integracionEstado?: { legadoCaido: boolean } };
const estadoMemoria = (g.__integracionEstado ??= { legadoCaido: false });

function modoActual(): "legado" | "directo" {
  return process.env.MODO_INTEGRACION === "directo" ? "directo" : "legado";
}

function filaAMatricula(fila: typeof matriculas.$inferSelect): Matricula {
  return {
    id: fila.id,
    numero: fila.numero,
    placa: fila.placa as Matricula["placa"],
    tramiteId: fila.tramiteId,
    anio: fila.anio,
    vigenteHasta: fila.vigenteHasta,
    emitidaEn: fila.emitidaEn.toISOString(),
    estado: fila.estado as Matricula["estado"],
  };
}

function esErrorUnicidad(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const err = error as { code?: unknown; cause?: unknown };
  const cause =
    typeof err.cause === "object" && err.cause !== null
      ? (err.cause as { code?: unknown })
      : null;
  return err.code === "23505" || cause?.code === "23505";
}

async function emitirMatricula(tramite: Tramite): Promise<Matricula> {
  const existente = await obtenerMatriculaPorTramite(tramite.id);
  if (existente) return existente;

  const ahora = hoy();
  const anio = ahora.getFullYear();
  const id = `mat-${randomUUID()}`;
  const numero = `MAT-${anio}-${randomUUID().slice(0, 8).toUpperCase()}`;
  const vigenteHasta = `${anio}-12-31`;

  try {
    const [creada] = await db
      .insert(matriculas)
      .values({
        id,
        numero,
        placa: tramite.placa,
        tramiteId: tramite.id,
        anio,
        vigenteHasta,
        emitidaEn: ahora,
        estado: "vigente",
      })
      .returning();

    return filaAMatricula(creada);
  } catch (error) {
    if (esErrorUnicidad(error)) {
      const yaEmitida = await obtenerMatriculaPorTramite(tramite.id);
      if (yaEmitida) return yaEmitida;
      throw new ErrorDominio(
        "TRANSICION_INVALIDA",
        "El vehículo ya cuenta con una matrícula vigente para este año",
      );
    }
    throw error;
  }
}

interface RegistroPort {
  cerrar(i: { tramite: Tramite; operadorId: string }): Promise<Matricula>;
}

class LegadoSuit implements RegistroPort {
  async cerrar(i: { tramite: Tramite; operadorId: string }): Promise<Matricula> {
    if (estadoMemoria.legadoCaido) {
      throw new ErrorDominio("SUIT_NO_DISPONIBLE", "El registro nacional legado SUIT no está disponible");
    }
    return emitirMatricula(i.tramite);
  }
}

class RegistroDirecto implements RegistroPort {
  async cerrar(i: { tramite: Tramite; operadorId: string }): Promise<Matricula> {
    return emitirMatricula(i.tramite);
  }
}

const puertoRegistral = (): RegistroPort =>
  modoActual() === "directo" ? new RegistroDirecto() : new LegadoSuit();

export async function obtenerMatriculaPorId(id: string): Promise<Matricula | null> {
  const [fila] = await db.select().from(matriculas).where(eq(matriculas.id, id)).limit(1);
  return fila ? filaAMatricula(fila) : null;
}

export async function obtenerMatriculaPorTramite(tramiteId: string): Promise<Matricula | null> {
  const [fila] = await db
    .select()
    .from(matriculas)
    .where(eq(matriculas.tramiteId, tramiteId))
    .orderBy(desc(matriculas.emitidaEn))
    .limit(1);
  return fila ? filaAMatricula(fila) : null;
}

// Anulación tras excepción aprobada (registro valida el trámite y la excepción). Idempotente:
// si ya estaba anulada, la devuelve igual para que un reintento pueda terminar el trámite.
export async function anularMatriculaDeTramite(tramiteId: string): Promise<Matricula | null> {
  const [anulada] = await db
    .update(matriculas)
    .set({ estado: "anulada" })
    .where(and(eq(matriculas.tramiteId, tramiteId), eq(matriculas.estado, "vigente")))
    .returning();
  if (anulada) return filaAMatricula(anulada);
  return obtenerMatriculaPorTramite(tramiteId);
}

export async function obtenerMatriculaVigentePorPlaca(placa: string): Promise<Matricula | null> {
  const [fila] = await db
    .select()
    .from(matriculas)
    .where(and(eq(matriculas.placa, placa), eq(matriculas.estado, "vigente")))
    .orderBy(desc(matriculas.emitidaEn))
    .limit(1);
  return fila ? filaAMatricula(fila) : null;
}

export async function listarMatriculasPorPlaca(placa: string): Promise<Matricula[]> {
  const filas = await db
    .select()
    .from(matriculas)
    .where(eq(matriculas.placa, placa))
    .orderBy(matriculas.emitidaEn);
  return filas.map(filaAMatricula);
}

export async function listarMatriculasDelDia(fecha: string): Promise<Matricula[]> {
  const [anio, mes, dia] = fecha.split("-").map(Number);
  if (!anio || !mes || !dia) {
    throw new ErrorDominio("VALIDACION_INVALIDA", "Formato de fecha inválido (YYYY-MM-DD)");
  }
  const inicio = new Date(anio, mes - 1, dia, 0, 0, 0, 0);
  const fin = new Date(anio, mes - 1, dia + 1, 0, 0, 0, 0);

  const filas = await db
    .select()
    .from(matriculas)
    .where(and(gte(matriculas.emitidaEn, inicio), lt(matriculas.emitidaEn, fin)))
    .orderBy(asc(matriculas.emitidaEn));
  return filas.map(filaAMatricula);
}

export async function contarPendientes(): Promise<number> {
  const filas = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(outboxIntegracion)
    .where(eq(outboxIntegracion.estado, "pendiente"));
  return filas[0]?.total ?? 0;
}

export async function solicitarCierre(tramite: Tramite, operadorId: string): Promise<Matricula> {
  try {
    const matricula = await puertoRegistral().cerrar({ tramite, operadorId });
    await audit.emit({
      tramiteId: tramite.id,
      tipo: "matricula.emitida",
      actor: operadorId,
      datos: { numero: matricula.numero, modo: modoActual() },
      datosPersonales: { placa: tramite.placa },
    });
    return matricula;
  } catch (error) {
    if (error instanceof ErrorDominio && error.codigo === "SUIT_NO_DISPONIBLE") {
      const ahora = hoy();
      await db
        .insert(outboxIntegracion)
        .values({
          id: `cierre-${randomUUID()}`,
          tramiteId: tramite.id,
          claveIdempotencia: `cerrar_matricula:${tramite.id}`,
          operacion: "cerrar_matricula",
          payload: JSON.stringify({ tramiteId: tramite.id, placa: tramite.placa }),
          estado: "pendiente",
          intentos: 0,
          creadoEn: ahora,
          actualizadoEn: ahora,
        })
        .onConflictDoNothing({ target: outboxIntegracion.claveIdempotencia });
      await audit.emit({ tramiteId: tramite.id, tipo: "integracion.encolada", actor: operadorId });
    }
    throw error;
  }
}

function esFalloTransitorio(error: unknown): boolean {
  return (
    error instanceof ErrorDominio &&
    (error.codigo === "SUIT_NO_DISPONIBLE" || error.codigo === "SERVICIO_NO_DISPONIBLE")
  );
}

async function procesarFilaOutbox(
  fila: typeof outboxIntegracion.$inferSelect,
  actorId: string,
): Promise<boolean> {
  try {
    const tramite = await tramites.get(fila.tramiteId);
    if (!tramite) {
      await db
        .update(outboxIntegracion)
        .set({
          estado: "error",
          actualizadoEn: hoy(),
          intentos: sql`${outboxIntegracion.intentos} + 1`,
        })
        .where(and(eq(outboxIntegracion.id, fila.id), eq(outboxIntegracion.estado, "pendiente")));
      await audit.emit({
        tramiteId: fila.tramiteId,
        tipo: "integracion.error",
        actor: actorId,
        datos: { codigo: "RECURSO_NO_ENCONTRADO" },
      });
      return false;
    }

    if (tramite.estado === "cierre_solicitado") {
      const matricula = await puertoRegistral().cerrar({ tramite, operadorId: actorId });
      await tramites.setEstado(
        tramite.id,
        "matriculado",
        actorId,
        "Cierre procesado desde cola de integración",
      );
      await audit.emit({
        tramiteId: tramite.id,
        tipo: "matricula.emitida",
        actor: actorId,
        datos: { numero: matricula.numero, modo: modoActual(), desdeOutbox: true },
        datosPersonales: { placa: tramite.placa },
      });
      await audit.emit({
        tramiteId: tramite.id,
        tipo: "registro.cierre_completado",
        actor: actorId,
      });
    }

    const [actualizada] = await db
      .update(outboxIntegracion)
      .set({
        estado: "procesado",
        actualizadoEn: hoy(),
        intentos: sql`${outboxIntegracion.intentos} + 1`,
      })
      .where(and(eq(outboxIntegracion.id, fila.id), eq(outboxIntegracion.estado, "pendiente")))
      .returning({ id: outboxIntegracion.id });

    if (actualizada) {
      await audit.emit({ tramiteId: fila.tramiteId, tipo: "integracion.procesada", actor: actorId });
      return true;
    }
    return false;
  } catch (error) {
    if (esFalloTransitorio(error)) {
      await db
        .update(outboxIntegracion)
        .set({
          actualizadoEn: hoy(),
          intentos: sql`${outboxIntegracion.intentos} + 1`,
        })
        .where(and(eq(outboxIntegracion.id, fila.id), eq(outboxIntegracion.estado, "pendiente")));
      throw error;
    }

    await db
      .update(outboxIntegracion)
      .set({
        estado: "error",
        actualizadoEn: hoy(),
        intentos: sql`${outboxIntegracion.intentos} + 1`,
      })
      .where(and(eq(outboxIntegracion.id, fila.id), eq(outboxIntegracion.estado, "pendiente")));
    await audit.emit({
      tramiteId: fila.tramiteId,
      tipo: "integracion.error",
      actor: actorId,
      datos: {
        codigo: error instanceof ErrorDominio ? error.codigo : "ERROR_INTERNO",
      },
    });
    return false;
  }
}

export async function procesarPendientes(actorId: string): Promise<number> {
  if (modoActual() === "legado" && estadoMemoria.legadoCaido) {
    throw new ErrorDominio("SUIT_NO_DISPONIBLE", "El registro nacional legado SUIT no está disponible");
  }

  const pendientes = await db
    .select()
    .from(outboxIntegracion)
    .where(eq(outboxIntegracion.estado, "pendiente"))
    .orderBy(asc(outboxIntegracion.creadoEn));

  let procesados = 0;
  for (const fila of pendientes) {
    if (await procesarFilaOutbox(fila, actorId)) {
      procesados++;
    }
  }
  return procesados;
}

export async function listarOutbox() {
  return db.select().from(outboxIntegracion).orderBy(outboxIntegracion.creadoEn);
}

export async function setLegadoCaido(caido: boolean, actorId = "sistema"): Promise<void> {
  estadoMemoria.legadoCaido = caido;
  await audit.emit({
    tipo: "integracion.legado_actualizado",
    actor: actorId,
    datos: { caido },
  });
  if (!caido) {
    await procesarPendientes(actorId);
  }
}

export const integracion: PuertoIntegracion = conectar("integracion", {
  async estado() {
    return {
      legado: estadoMemoria.legadoCaido ? ("caido" as const) : ("arriba" as const),
      modo: modoActual(),
      pendientes: await contarPendientes(),
    };
  },
});
