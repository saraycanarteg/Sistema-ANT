import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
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
import { matriculas, outboxIntegracion } from "./schema";

let legadoCaido = false;

function modoActual(): "legado" | "directo" {
  return process.env.MODO_INTEGRACION === "directo" ? "directo" : "legado";
}

interface RegistroPort {
  cerrar(i: { tramite: Tramite; operadorId: string }): Promise<Matricula>;
}

class LegadoSuit implements RegistroPort {
  async cerrar(i: { tramite: Tramite; operadorId: string }): Promise<Matricula> {
    if (legadoCaido) throw new ErrorDominio("SUIT_NO_DISPONIBLE", "El registro nacional legado SUIT no está disponible");

    const anio = hoy().getFullYear();
    const id = `mat-${randomUUID()}`;
    const numero = `MAT-${anio}-${randomUUID().slice(0, 8).toUpperCase()}`;
    const vigenteHasta = `${anio}-12-31`;

    await db.insert(matriculas).values({
      id,
      numero,
      placa: i.tramite.placa,
      tramiteId: i.tramite.id,
      anio,
      vigenteHasta,
      emitidaEn: hoy(),
      estado: "vigente",
    });

    return {
      id,
      numero,
      placa: i.tramite.placa,
      tramiteId: i.tramite.id,
      anio,
      vigenteHasta,
      emitidaEn: hoy().toISOString(),
      estado: "vigente",
    };
  }
}

class RegistroDirecto implements RegistroPort {
  async cerrar(i: { tramite: Tramite; operadorId: string }): Promise<Matricula> {
    return new LegadoSuit().cerrar(i);
  }
}

const puertoRegistral = (): RegistroPort =>
  modoActual() === "directo" ? new RegistroDirecto() : new LegadoSuit();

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
      await db.insert(outboxIntegracion).values({
        id: `cierre-${randomUUID()}`,
        tramiteId: tramite.id,
        operacion: "cerrar_matricula",
        payload: JSON.stringify({ tramiteId: tramite.id, placa: tramite.placa }),
        estado: "pendiente",
        intentos: 0,
        creadoEn: ahora,
        actualizadoEn: ahora,
      });
      await audit.emit({ tramiteId: tramite.id, tipo: "integracion.encolada", actor: operadorId });
    }
    throw error;
  }
}

export async function procesarPendientes(actorId: string): Promise<number> {
  if (legadoCaido) throw new ErrorDominio("SUIT_NO_DISPONIBLE", "El registro nacional legado SUIT no está disponible");

  const pendientes = await db
    .select()
    .from(outboxIntegracion)
    .where(eq(outboxIntegracion.estado, "pendiente"));

  let procesados = 0;
  for (const fila of pendientes) {
    await db
      .update(outboxIntegracion)
      .set({ estado: "procesado", actualizadoEn: hoy(), intentos: sql`${outboxIntegracion.intentos} + 1` })
      .where(eq(outboxIntegracion.id, fila.id));
    await audit.emit({ tramiteId: fila.tramiteId, tipo: "integracion.procesada", actor: actorId });
    procesados++;
  }
  return procesados;
}

export async function listarOutbox() {
  return db.select().from(outboxIntegracion).orderBy(outboxIntegracion.creadoEn);
}

export async function setLegadoCaido(caido: boolean): Promise<void> {
  legadoCaido = caido;
}

export const integracion: PuertoIntegracion = conectar("integracion", {
  async estado() {
    return {
      legado: legadoCaido ? ("caido" as const) : ("arriba" as const),
      modo: modoActual(),
      pendientes: await contarPendientes(),
    };
  },
});
