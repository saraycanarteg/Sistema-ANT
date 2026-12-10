import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, ne } from "drizzle-orm";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { conectar } from "@/lib/servicios";
import {
  ErrorDominio,
  hoy,
  puedeTransicionar,
  type MunicipioId,
  type PuertoTramites,
  type Tramite,
  type TramiteDetalle,
} from "@/lib/contracts";
import { obtenerMatriculaPorTramite } from "@/lib/integracion";
import { turnos } from "@/lib/turnos";
import { historialTramites, tramitesTabla } from "./schema";

function filaATramite(fila: typeof tramitesTabla.$inferSelect): Tramite {
  return {
    id: fila.id,
    placa: fila.placa as Tramite["placa"],
    tipo: fila.tipo as Tramite["tipo"],
    cedulaSolicitante: fila.cedulaSolicitante as Tramite["cedulaSolicitante"],
    municipioId: fila.municipioId as Tramite["municipioId"],
    estado: fila.estado as Tramite["estado"],
    creadoEn: fila.creadoEn.toISOString(),
    actualizadoEn: fila.actualizadoEn.toISOString(),
  };
}

async function obtenerTramite(id: string): Promise<Tramite | null> {
  const [fila] = await db.select().from(tramitesTabla).where(eq(tramitesTabla.id, id)).limit(1);
  return fila ? filaATramite(fila) : null;
}

export const tramites: PuertoTramites = conectar("tramites", {
  async crear(i) {
    const [abierto] = await db
      .select()
      .from(tramitesTabla)
      .where(
        and(
          eq(tramitesTabla.placa, i.placa),
          eq(tramitesTabla.cedulaSolicitante, i.cedulaSolicitante),
          ne(tramitesTabla.estado, "matriculado"),
          ne(tramitesTabla.estado, "anulado"),
          ne(tramitesTabla.estado, "rtv_rechazada"),
        ),
      )
      .orderBy(desc(tramitesTabla.actualizadoEn))
      .limit(1);

    if (abierto) return filaATramite(abierto);

    const ahora = hoy();
    const id = `tramite-${randomUUID()}`;
    await db.insert(tramitesTabla).values({
      id,
      placa: i.placa,
      tipo: i.tipo,
      cedulaSolicitante: i.cedulaSolicitante,
      municipioId: "quito",
      estado: "iniciado",
      creadoEn: ahora,
      actualizadoEn: ahora,
    });
    await db.insert(historialTramites).values({
      tramiteId: id,
      estado: "iniciado",
      en: ahora,
      actor: i.cedulaSolicitante,
    });

    await audit.emit({
      tramiteId: id,
      tipo: "tramite.creado",
      actor: i.cedulaSolicitante,
      datos: { tipo: i.tipo },
    });

    return (await obtenerTramite(id)) as Tramite;
  },

  async get(id) {
    return obtenerTramite(id);
  },

  async setEstado(id, estado, actor, motivo) {
    const actual = await obtenerTramite(id);
    if (!actual) throw new ErrorDominio("RECURSO_NO_ENCONTRADO", "Trámite no encontrado");
    if (!puedeTransicionar(actual.estado, estado)) {
      throw new ErrorDominio("TRANSICION_INVALIDA", `No se puede pasar de ${actual.estado} a ${estado}`);
    }

    const ahora = hoy();
    await db
      .update(tramitesTabla)
      .set({ estado, actualizadoEn: ahora })
      .where(eq(tramitesTabla.id, id));
    await db.insert(historialTramites).values({
      tramiteId: id,
      estado,
      en: ahora,
      actor,
      motivo: motivo ?? null,
    });

    await audit.emit({
      tramiteId: id,
      tipo: "tramite.estado_cambiado",
      actor,
      datos: { desde: actual.estado, hacia: estado, ...(motivo ? { motivo } : {}) },
    });

    return { ...actual, estado, actualizadoEn: ahora.toISOString() };
  },
});

export async function fijarMunicipioTramite(id: string, municipioId: MunicipioId): Promise<Tramite | null> {
  const actual = await obtenerTramite(id);
  if (!actual) return null;
  await db
    .update(tramitesTabla)
    .set({ municipioId, actualizadoEn: hoy() })
    .where(eq(tramitesTabla.id, id));
  return obtenerTramite(id);
}

export async function listarMisTramites(cedula: string): Promise<Tramite[]> {
  const filas = await db
    .select()
    .from(tramitesTabla)
    .where(eq(tramitesTabla.cedulaSolicitante, cedula))
    .orderBy(desc(tramitesTabla.actualizadoEn));
  return filas.map(filaATramite);
}

export async function obtenerDetalle(id: string): Promise<TramiteDetalle | null> {
  const tramite = await obtenerTramite(id);
  if (!tramite) return null;

  const [historial, matricula, turnoId] = await Promise.all([
    db
      .select()
      .from(historialTramites)
      .where(eq(historialTramites.tramiteId, id))
      .orderBy(asc(historialTramites.en)),
    obtenerMatriculaPorTramite(id),
    // Si turnos no responde, el expediente se muestra igual, solo sin el enlace al turno.
    turnos.turnoDe(id).catch(() => null),
  ]);

  return {
    ...tramite,
    historial: historial.map((fila) => ({
      estado: fila.estado as Tramite["estado"],
      en: fila.en.toISOString(),
      actor: fila.actor,
      motivo: fila.motivo ?? undefined,
    })),
    turnoId,
    // Pagos no expone la orden por trámite en su puerto; el expediente no la usa.
    ordenId: null,
    matriculaId: matricula?.id ?? null,
  };
}
