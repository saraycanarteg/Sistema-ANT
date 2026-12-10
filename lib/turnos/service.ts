import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, lte, or, sql } from "drizzle-orm";
import { z } from "zod";
import { antifraude } from "@/lib/antifraude";
import { audit } from "@/lib/audit";
import {
  ErrorDominio,
  hoy,
  hoyISO,
  MUNICIPIOS,
  ReservarTurno,
  SEDES,
  Servicio,
  type FilaDia,
  type MunicipioId,
  type Sede,
  type Slot,
  type Turno,
  type TurnoConQR,
} from "@/lib/contracts";
import { db } from "@/lib/db";
import { integracion } from "@/lib/integracion";
import { pagos } from "@/lib/pagos";
import { tramites } from "@/lib/tramites";
import { verificarSolicitante } from "./autorizacion";
import { firmarToken, hashToken, verificarToken } from "./qr";
import { listaEspera, slots, turnosTabla } from "./schema";

type FilaSlot = typeof slots.$inferSelect;
type FilaTurno = typeof turnosTabla.$inferSelect;

export const FechaSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida (formato YYYY-MM-DD)");

export const SlotsQuerySchema = z.object({
  sedeId: z.string().min(1, "Sede requerida"),
  fecha: FechaSchema,
  servicio: Servicio,
});

export const ReprogramarSchema = z.object({ slotId: z.string().min(1, "Horario requerido") });

export const CapacidadSchema = z.object({
  sedeId: z.string().min(1, "Sede requerida"),
  fecha: FechaSchema,
  servicio: Servicio,
  capacidad: z.number().int().min(1).max(500),
});

export interface ContextoReserva {
  ip?: string;
  deviceId?: string;
  cedula?: string;
  sinAntifraude?: boolean;
}

export const ListaEsperaSchema = z.object({
  sedeId: z.string().min(1, "Sede requerida"),
  fecha: FechaSchema,
  servicio: Servicio,
});

export interface SedeDisponible extends Sede {
  porConvenio: boolean;
}

export interface FilaTablero {
  sedeId: string;
  sede: string;
  servicio: Turno["servicio"];
  capacidadHoy: number;
  capacidadFranja: number;
  libresHoy: number;
  esperaMin: number;
  proximoLibre: string | null;
}

export interface Tablero {
  filas: FilaTablero[];
  integracion: Awaited<ReturnType<typeof integracion.estado>>;
  actualizadoEn: string;
}

export interface PosicionEspera {
  posicion: number;
}

const pad = (n: number) => String(n).padStart(2, "0");

function partesFecha(fecha: string) {
  const [anio, mes, dia] = fecha.split("-").map(Number);
  return { anio, mes, dia };
}

function finDelDia(fecha: string): Date {
  const { anio, mes, dia } = partesFecha(fecha);
  return new Date(anio, mes - 1, dia + 1, 0, 0, 0, 0);
}

function horaActual(): string {
  const ahora = hoy();
  return `${pad(ahora.getHours())}:${pad(ahora.getMinutes())}`;
}

function aMinutos(hora: string): number {
  const [h, m] = hora.split(":").map(Number);
  return h * 60 + m;
}

const aHora = (minutos: number) => `${pad(Math.floor(minutos / 60))}:${pad(minutos % 60)}`;

function franjasDe(sede: Sede, fecha: string): string[] {
  const { anio, mes, dia } = partesFecha(fecha);
  const diaSemana = new Date(anio, mes - 1, dia).getDay();
  if (!sede.diasHabiles.includes(diaSemana)) return [];

  const franjas: string[] = [];
  const fin = aMinutos(sede.horaFin);
  for (let t = aMinutos(sede.horaInicio); t < fin; t += sede.duracionFranjaMin) {
    franjas.push(aHora(t));
  }
  return franjas;
}

function aSlot(fila: FilaSlot): Slot {
  return {
    id: fila.id,
    sedeId: fila.sedeId,
    servicio: fila.servicio as Slot["servicio"],
    fecha: fila.fecha,
    hora: fila.hora,
    capacidad: fila.capacidad,
    ocupados: fila.ocupados,
  };
}

function aTurno(fila: FilaTurno): Turno {
  return {
    id: fila.id,
    tramiteId: fila.tramiteId,
    sedeId: fila.sedeId,
    servicio: fila.servicio as Turno["servicio"],
    fecha: fila.fecha,
    hora: fila.hora,
    estado: fila.estado as Turno["estado"],
    reprogramaciones: fila.reprogramaciones,
  };
}

function aTurnoConQR(fila: FilaTurno): TurnoConQR {
  return { ...aTurno(fila), qr: firmarToken(fila.id, fila.tokenExpiraEn) };
}

function esConflictoUnico(e: unknown): boolean {
  let actual: unknown = e;
  for (let i = 0; i < 4 && actual; i++) {
    if ((actual as { code?: string }).code === "23505") return true;
    actual = (actual as { cause?: unknown }).cause;
  }
  return false;
}

function validarFechaNoPasada(fecha: string) {
  if (fecha < hoyISO()) {
    throw new ErrorDominio("VALIDACION_INVALIDA", "No se puede operar sobre una fecha pasada");
  }
}

function validarHoraDeHoy(fecha: string, hora: string) {
  if (fecha === hoyISO() && hora <= horaActual()) {
    throw new ErrorDominio("VALIDACION_INVALIDA", "Ese horario ya pasó");
  }
}

function sedePermitida(municipioId: MunicipioId, sedeId: string): boolean {
  const sede = SEDES.find((s) => s.id === sedeId);
  return Boolean(
    sede && (sede.municipioId === municipioId || sede.compartidaCon.includes(municipioId)),
  );
}

export async function asegurarSlots(sede: Sede, fecha: string, servicio: Turno["servicio"]): Promise<FilaSlot[]> {
  const franjas = franjasDe(sede, fecha);
  if (franjas.length > 0) {
    await db
      .insert(slots)
      .values(
        franjas.map((hora) => ({
          id: `${sede.id}:${servicio}:${fecha}:${hora}`,
          sedeId: sede.id,
          servicio,
          fecha,
          hora,
          capacidad: sede.capacidadPorFranja,
          ocupados: 0,
        })),
      )
      .onConflictDoNothing();
  }

  return db
    .select()
    .from(slots)
    .where(
      and(eq(slots.sedeId, sede.id), eq(slots.servicio, servicio), eq(slots.fecha, fecha)),
    )
    .orderBy(asc(slots.hora));
}

async function obtenerTurno(id: string): Promise<FilaTurno> {
  const [fila] = await db.select().from(turnosTabla).where(eq(turnosTabla.id, id)).limit(1);
  if (!fila) throw new ErrorDominio("RECURSO_NO_ENCONTRADO", "Turno no encontrado");
  return fila;
}

async function obtenerSlot(id: string): Promise<FilaSlot> {
  const [fila] = await db.select().from(slots).where(eq(slots.id, id)).limit(1);
  if (!fila) throw new ErrorDominio("RECURSO_NO_ENCONTRADO", "Horario no encontrado");
  return fila;
}

export async function listarSedes(tramiteId: string): Promise<SedeDisponible[]> {
  const tramite = await tramites.get(tramiteId);
  if (!tramite) throw new ErrorDominio("RECURSO_NO_ENCONTRADO", "Trámite no encontrado");

  return SEDES.filter(
    (sede) => sede.municipioId === tramite.municipioId || sede.compartidaCon.includes(tramite.municipioId),
  ).map((sede) => ({ ...sede, porConvenio: sede.municipioId !== tramite.municipioId }));
}

export async function listarSlots(input: z.infer<typeof SlotsQuerySchema>): Promise<Slot[]> {
  const sede = SEDES.find((s) => s.id === input.sedeId);
  if (!sede) throw new ErrorDominio("RECURSO_NO_ENCONTRADO", "Sede no encontrada");
  if (!sede.servicios.includes(input.servicio)) {
    throw new ErrorDominio("VALIDACION_INVALIDA", "La sede no atiende ese servicio");
  }
  validarFechaNoPasada(input.fecha);

  const filas = await asegurarSlots(sede, input.fecha, input.servicio);
  const ahora = horaActual();
  return filas
    .filter((fila) => !(input.fecha === hoyISO() && fila.hora <= ahora))
    .map(aSlot);
}

export async function actualizarCapacidad(
  input: z.infer<typeof CapacidadSchema>,
  actorId: string,
): Promise<Slot[]> {
  const sede = SEDES.find((s) => s.id === input.sedeId);
  if (!sede) throw new ErrorDominio("RECURSO_NO_ENCONTRADO", "Sede no encontrada");
  if (!sede.servicios.includes(input.servicio)) {
    throw new ErrorDominio("VALIDACION_INVALIDA", "La sede no atiende ese servicio");
  }
  validarFechaNoPasada(input.fecha);

  const filas = await asegurarSlots(sede, input.fecha, input.servicio);
  const ocupadosMaximos = filas.reduce((max, fila) => Math.max(max, fila.ocupados), 0);
  if (input.capacidad < ocupadosMaximos) {
    throw new ErrorDominio(
      "VALIDACION_INVALIDA",
      `La capacidad no puede ser menor a los ${ocupadosMaximos} turnos ya reservados`,
    );
  }

  await db
    .update(slots)
    .set({ capacidad: input.capacidad })
    .where(
      and(
        eq(slots.sedeId, input.sedeId),
        eq(slots.fecha, input.fecha),
        eq(slots.servicio, input.servicio),
      ),
    );

  await audit.emit({
    tipo: "turno.capacidad_actualizada",
    actor: actorId,
    datos: {
      sedeId: input.sedeId,
      fecha: input.fecha,
      servicio: input.servicio,
      capacidad: input.capacidad,
    },
  });

  return listarSlots(input);
}

export async function reservar(
  input: z.infer<typeof ReservarTurno>,
  actorId: string,
  contexto: ContextoReserva = {},
): Promise<TurnoConQR> {
  const tramite = await tramites.get(input.tramiteId);
  if (!tramite) throw new ErrorDominio("RECURSO_NO_ENCONTRADO", "Trámite no encontrado");
  if (tramite.estado === "turno_reservado") {
    throw new ErrorDominio("TURNO_DUPLICADO", "Este trámite ya tiene un turno vigente");
  }
  if (tramite.estado !== "pagado" || !(await pagos.estaPagado(input.tramiteId))) {
    throw new ErrorDominio("PAGO_NO_VERIFICADO", "El turno se reserva solo con el pago verificado");
  }

  if (!contexto.sinAntifraude) {
    const evaluacion = await antifraude.evaluar({
      accion: "reserva",
      ip: contexto.ip ?? "127.0.0.1",
      deviceId: contexto.deviceId,
      cedula: contexto.cedula,
    });
    if (!evaluacion.permitido) {
      throw new ErrorDominio("LIMITE_TASA_EXCEDIDO", "Demasiadas reservas seguidas; intenta más tarde");
    }
  }

  const prevalidacion = await pagos.prevalidar(input.tramiteId);
  if (prevalidacion.hayBloqueo) {
    throw new ErrorDominio("BLOQUEO_VIGENTE", "El trámite tiene un bloqueo vigente");
  }
  if (prevalidacion.haySinRespuesta) {
    throw new ErrorDominio("PREVALIDACION_PENDIENTE", "Falta la respuesta de una entidad");
  }

  const servicio: Turno["servicio"] = prevalidacion.requiereRtv ? "rtv" : "ventanilla";
  const slot = await obtenerSlot(input.slotId);
  if (!sedePermitida(tramite.municipioId, slot.sedeId)) {
    throw new ErrorDominio("VALIDACION_INVALIDA", "Esa sede no atiende a tu municipio");
  }
  if (slot.servicio !== servicio) {
    throw new ErrorDominio("VALIDACION_INVALIDA", "Ese horario no corresponde al servicio del trámite");
  }
  validarFechaNoPasada(slot.fecha);
  validarHoraDeHoy(slot.fecha, slot.hora);

  const placa = tramite.placa.trim().toUpperCase();
  const [vigente] = await db
    .select({ id: turnosTabla.id })
    .from(turnosTabla)
    .where(
      and(
        or(eq(turnosTabla.tramiteId, input.tramiteId), eq(turnosTabla.placa, placa)),
        eq(turnosTabla.estado, "vigente"),
      ),
    )
    .limit(1);
  if (vigente) throw new ErrorDominio("TURNO_DUPLICADO", "Este vehículo ya tiene un turno vigente");

  const ahora = hoy();
  const turnoId = randomUUID();
  const expiraEn = finDelDia(slot.fecha);
  const token = firmarToken(turnoId, expiraEn);

  try {
    await db.transaction(async (tx) => {
      const [ocupado] = await tx
        .update(slots)
        .set({ ocupados: sql`${slots.ocupados} + 1` })
        .where(and(eq(slots.id, slot.id), sql`${slots.ocupados} < ${slots.capacidad}`))
        .returning({ id: slots.id });

      if (!ocupado) throw new ErrorDominio("CUPO_AGOTADO", "Ese horario ya no tiene cupos");

      await tx.insert(turnosTabla).values({
        id: turnoId,
        tramiteId: input.tramiteId,
        placa,
        municipioId: tramite.municipioId,
        slotId: slot.id,
        sedeId: slot.sedeId,
        servicio: slot.servicio,
        fecha: slot.fecha,
        hora: slot.hora,
        estado: "vigente",
        reprogramaciones: 0,
        tokenHash: hashToken(token),
        tokenExpiraEn: expiraEn,
        creadoEn: ahora,
        actualizadoEn: ahora,
      });
    });
  } catch (e) {
    if (esConflictoUnico(e)) {
      throw new ErrorDominio("TURNO_DUPLICADO", "Este vehículo ya tiene un turno vigente");
    }
    throw e;
  }

  try {
    await tramites.setEstado(input.tramiteId, "turno_reservado", actorId);
  } catch (e) {
    await compensarReserva(turnoId, slot.id);
    throw e;
  }

  await audit.emit({
    tramiteId: input.tramiteId,
    tipo: "turno.reservado",
    actor: actorId,
    datos: { turnoId, slotId: slot.id, sedeId: slot.sedeId, servicio: slot.servicio, fecha: slot.fecha, hora: slot.hora },
  });

  return aTurnoConQR(await obtenerTurno(turnoId));
}

async function compensarReserva(turnoId: string, slotId: string) {
  await db.transaction(async (tx) => {
    const [borrado] = await tx
      .delete(turnosTabla)
      .where(eq(turnosTabla.id, turnoId))
      .returning({ id: turnosTabla.id });
    if (borrado) {
      await tx
        .update(slots)
        .set({ ocupados: sql`greatest(${slots.ocupados} - 1, 0)` })
        .where(eq(slots.id, slotId));
    }
  });
}

export async function autorizarTramite(tramiteId: string, cedula: string): Promise<void> {
  const tramite = await tramites.get(tramiteId);
  if (!tramite) throw new ErrorDominio("RECURSO_NO_ENCONTRADO", "Trámite no encontrado");
  verificarSolicitante(tramite.cedulaSolicitante, cedula);
}

export async function autorizarTurno(id: string, cedula: string): Promise<void> {
  const turno = await obtenerTurno(id);
  await autorizarTramite(turno.tramiteId, cedula);
}

export async function getTurno(id: string): Promise<TurnoConQR> {
  return aTurnoConQR(await obtenerTurno(id));
}

export async function reprogramar(
  id: string,
  slotId: string,
  actorId: string,
): Promise<TurnoConQR> {
  const turno = await obtenerTurno(id);
  if (turno.estado !== "vigente") {
    throw new ErrorDominio("TRANSICION_INVALIDA", "Solo se puede reprogramar un turno vigente");
  }

  const municipio = MUNICIPIOS[turno.municipioId as MunicipioId];
  const maximo = municipio?.maxReprogramaciones ?? 2;
  if (turno.reprogramaciones >= maximo) {
    throw new ErrorDominio("REPROGRAMACIONES_AGOTADAS", "No quedan reprogramaciones gratuitas");
  }

  const nuevo = await obtenerSlot(slotId);
  if (!sedePermitida(turno.municipioId as MunicipioId, nuevo.sedeId)) {
    throw new ErrorDominio("VALIDACION_INVALIDA", "Esa sede no atiende a tu municipio");
  }
  if (nuevo.id === turno.slotId) {
    throw new ErrorDominio("VALIDACION_INVALIDA", "Ese ya es el horario actual del turno");
  }
  if (nuevo.servicio !== turno.servicio) {
    throw new ErrorDominio("VALIDACION_INVALIDA", "El nuevo horario no corresponde al servicio del turno");
  }
  validarFechaNoPasada(nuevo.fecha);
  validarHoraDeHoy(nuevo.fecha, nuevo.hora);

  const ahora = hoy();
  const expiraEn = finDelDia(nuevo.fecha);
  const token = firmarToken(id, expiraEn);

  const [actualizado] = await db.transaction(async (tx) => {
    const [ocupado] = await tx
      .update(slots)
      .set({ ocupados: sql`${slots.ocupados} + 1` })
      .where(and(eq(slots.id, nuevo.id), sql`${slots.ocupados} < ${slots.capacidad}`))
      .returning({ id: slots.id });

    if (!ocupado) throw new ErrorDominio("CUPO_AGOTADO", "Ese horario ya no tiene cupos");

    await tx
      .update(slots)
      .set({ ocupados: sql`greatest(${slots.ocupados} - 1, 0)` })
      .where(eq(slots.id, turno.slotId));

    return tx
      .update(turnosTabla)
      .set({
        slotId: nuevo.id,
        sedeId: nuevo.sedeId,
        fecha: nuevo.fecha,
        hora: nuevo.hora,
        reprogramaciones: turno.reprogramaciones + 1,
        tokenHash: hashToken(token),
        tokenExpiraEn: expiraEn,
        actualizadoEn: ahora,
      })
      .where(eq(turnosTabla.id, id))
      .returning();
  });

  await audit.emit({
    tramiteId: turno.tramiteId,
    tipo: "turno.reprogramado",
    actor: actorId,
    datos: {
      turnoId: id,
      desde: turno.slotId,
      hacia: nuevo.id,
      reprogramaciones: actualizado.reprogramaciones,
    },
  });

  await promoverEspera(turno.slotId, actorId);

  return aTurnoConQR(actualizado);
}

export async function cancelar(id: string, actorId: string): Promise<Turno> {
  const turno = await obtenerTurno(id);
  if (turno.estado !== "vigente") {
    throw new ErrorDominio("TRANSICION_INVALIDA", "Solo se puede cancelar un turno vigente");
  }

  const [cancelado] = await db.transaction(async (tx) => {
    const filas = await tx
      .update(turnosTabla)
      .set({ estado: "cancelado", actualizadoEn: hoy() })
      .where(eq(turnosTabla.id, id))
      .returning();

    await tx
      .update(slots)
      .set({ ocupados: sql`greatest(${slots.ocupados} - 1, 0)` })
      .where(eq(slots.id, turno.slotId));

    return filas;
  });

  try {
    await tramites.setEstado(turno.tramiteId, "pagado", actorId, "Turno cancelado");
  } catch (e) {
    await compensarCancelacion(id, turno.slotId);
    throw e;
  }

  await audit.emit({
    tramiteId: turno.tramiteId,
    tipo: "turno.cancelado",
    actor: actorId,
    datos: { turnoId: id, slotId: turno.slotId },
  });

  await promoverEspera(turno.slotId, actorId);

  return aTurno(cancelado);
}

async function promoverEspera(slotId: string, actorId: string) {
  const slot = await obtenerSlot(slotId);
  const [siguiente] = await db
    .select()
    .from(listaEspera)
    .where(
      and(
        eq(listaEspera.sedeId, slot.sedeId),
        eq(listaEspera.fecha, slot.fecha),
        eq(listaEspera.servicio, slot.servicio),
      ),
    )
    .orderBy(asc(listaEspera.creadoEn))
    .limit(1);
  if (!siguiente) return;

  try {
    await reservar(
      { tramiteId: siguiente.tramiteId, slotId: slot.id },
      actorId,
      { sinAntifraude: true },
    );
  } catch {
    return;
  }

  await db.delete(listaEspera).where(eq(listaEspera.id, siguiente.id));
  await audit.emit({
    tramiteId: siguiente.tramiteId,
    tipo: "turno.promovido",
    actor: actorId,
    datos: { slotId: slot.id, esperaId: siguiente.id },
  });
}

async function compensarCancelacion(turnoId: string, slotId: string) {
  await db.transaction(async (tx) => {
    await tx
      .update(turnosTabla)
      .set({ estado: "vigente", actualizadoEn: hoy() })
      .where(eq(turnosTabla.id, turnoId));
    await tx
      .update(slots)
      .set({ ocupados: sql`${slots.ocupados} + 1` })
      .where(eq(slots.id, slotId));
  });
}

export async function consumirQR(
  token: string,
  placa: string,
  etapa: Turno["servicio"],
  operadorId: string,
): Promise<{ turnoId: string; tramiteId: string }> {
  const verificado = verificarToken(token);
  if (!verificado) {
    throw new ErrorDominio("TOKEN_INVALIDO_O_CONSUMIDO", "Código QR inválido o vencido");
  }

  const turno = await obtenerTurno(verificado.turnoId);
  if (turno.tokenHash !== hashToken(token) || turno.estado !== "vigente") {
    throw new ErrorDominio("TOKEN_INVALIDO_O_CONSUMIDO", "Código QR inválido o ya consumido");
  }
  if (turno.servicio !== etapa) {
    throw new ErrorDominio("VALIDACION_INVALIDA", "El turno no corresponde a esta etapa");
  }
  if (turno.fecha !== hoyISO()) {
    throw new ErrorDominio("VALIDACION_INVALIDA", "El turno no corresponde al día de hoy");
  }
  if (turno.placa.toUpperCase() !== placa.trim().toUpperCase()) {
    throw new ErrorDominio("VALIDACION_INVALIDA", "La placa no coincide con la del turno");
  }

  const ahora = hoy();
  const [consumido] = await db
    .update(turnosTabla)
    .set({ estado: "consumido", consumidoEn: ahora, actualizadoEn: ahora })
    .where(and(eq(turnosTabla.id, turno.id), eq(turnosTabla.estado, "vigente")))
    .returning({ id: turnosTabla.id });

  if (!consumido) {
    throw new ErrorDominio("TOKEN_INVALIDO_O_CONSUMIDO", "Código QR inválido o ya consumido");
  }

  await audit.emit({
    tramiteId: turno.tramiteId,
    tipo: "turno.consumido",
    actor: operadorId,
    datos: { turnoId: turno.id, sedeId: turno.sedeId, servicio: turno.servicio },
  });

  return { turnoId: turno.id, tramiteId: turno.tramiteId };
}

// El expediente lo usa para enlazar el turno: el más reciente del trámite, vigente o ya usado.
export async function turnoDe(tramiteId: string): Promise<string | null> {
  const [fila] = await db
    .select({ id: turnosTabla.id })
    .from(turnosTabla)
    .where(eq(turnosTabla.tramiteId, tramiteId))
    .orderBy(desc(turnosTabla.creadoEn))
    .limit(1);
  return fila?.id ?? null;
}

export async function listarDelDia(fecha: string): Promise<FilaDia[]> {
  const filas = await db
    .select()
    .from(turnosTabla)
    .where(eq(turnosTabla.fecha, fecha))
    .orderBy(asc(turnosTabla.hora));

  return filas.map((fila) => ({
    tramiteId: fila.tramiteId,
    turnoId: fila.id,
    sedeId: fila.sedeId,
    en: fila.actualizadoEn.toISOString(),
    estado: fila.estado,
  }));
}

export interface TurnoDelDia {
  turnoId: string;
  tramiteId: string;
  placa: string;
  sedeId: string;
  servicio: Turno["servicio"];
  fecha: string;
  hora: string;
  estado: Turno["estado"];
  reprogramaciones: number;
  en: string;
}

export async function listarTurnosDelDia(fecha: string): Promise<TurnoDelDia[]> {
  const filas = await db
    .select()
    .from(turnosTabla)
    .where(eq(turnosTabla.fecha, fecha))
    .orderBy(asc(turnosTabla.hora));

  return filas.map((fila) => ({
    turnoId: fila.id,
    tramiteId: fila.tramiteId,
    placa: fila.placa,
    sedeId: fila.sedeId,
    servicio: fila.servicio as Turno["servicio"],
    fecha: fila.fecha,
    hora: fila.hora,
    estado: fila.estado as Turno["estado"],
    reprogramaciones: fila.reprogramaciones,
    en: fila.actualizadoEn.toISOString(),
  }));
}

export async function listarEspera(
  tramiteId: string,
  input: z.infer<typeof ListaEsperaSchema>,
  actorId: string,
): Promise<PosicionEspera> {
  const tramite = await tramites.get(tramiteId);
  if (!tramite) throw new ErrorDominio("RECURSO_NO_ENCONTRADO", "Trámite no encontrado");

  const sede = SEDES.find((s) => s.id === input.sedeId);
  if (!sede) throw new ErrorDominio("RECURSO_NO_ENCONTRADO", "Sede no encontrada");
  if (!sedePermitida(tramite.municipioId, input.sedeId)) {
    throw new ErrorDominio("VALIDACION_INVALIDA", "Esa sede no atiende a tu municipio");
  }
  if (!sede.servicios.includes(input.servicio)) {
    throw new ErrorDominio("VALIDACION_INVALIDA", "La sede no atiende ese servicio");
  }
  validarFechaNoPasada(input.fecha);

  await db
    .insert(listaEspera)
    .values({
      id: randomUUID(),
      tramiteId,
      sedeId: input.sedeId,
      fecha: input.fecha,
      servicio: input.servicio,
      creadoEn: hoy(),
    })
    .onConflictDoNothing();

  const [fila] = await db
    .select({ creadoEn: listaEspera.creadoEn })
    .from(listaEspera)
    .where(
      and(
        eq(listaEspera.tramiteId, tramiteId),
        eq(listaEspera.sedeId, input.sedeId),
        eq(listaEspera.fecha, input.fecha),
        eq(listaEspera.servicio, input.servicio),
      ),
    )
    .limit(1);

  const [{ total }] = await db
    .select({ total: sql<number>`count(*)::int` })
    .from(listaEspera)
    .where(
      and(
        eq(listaEspera.sedeId, input.sedeId),
        eq(listaEspera.fecha, input.fecha),
        eq(listaEspera.servicio, input.servicio),
        fila ? lte(listaEspera.creadoEn, fila.creadoEn) : undefined,
      ),
    );

  await audit.emit({
    tramiteId,
    tipo: "turno.lista_espera",
    actor: actorId,
    datos: { sedeId: input.sedeId, servicio: input.servicio, fecha: input.fecha },
  });

  return { posicion: total };
}

export async function tablero(): Promise<Tablero> {
  const fecha = hoyISO();
  const ahoraHora = horaActual();
  const filas: FilaTablero[] = [];

  for (const sede of SEDES) {
    for (const servicio of sede.servicios) {
      const franjas = await asegurarSlots(sede, fecha, servicio);
      const capacidadHoy = franjas.reduce((total, fila) => total + fila.capacidad, 0);
      const capacidadFranja = franjas[0]?.capacidad ?? 0;
      const libresHoy = franjas.reduce(
        (total, fila) => total + Math.max(0, fila.capacidad - fila.ocupados),
        0,
      );
      const proximoLibre = franjas.find((fila) => fila.ocupados < fila.capacidad && fila.hora > ahoraHora);

      const [{ total: enEspera }] = await db
        .select({ total: sql<number>`count(*)::int` })
        .from(listaEspera)
        .where(
          and(
            eq(listaEspera.sedeId, sede.id),
            eq(listaEspera.servicio, servicio),
            eq(listaEspera.fecha, fecha),
          ),
        );

      filas.push({
        sedeId: sede.id,
        sede: sede.nombre,
        servicio,
        capacidadHoy,
        capacidadFranja,
        libresHoy,
        esperaMin: enEspera * 10,
        proximoLibre: proximoLibre?.hora ?? null,
      });
    }
  }

  return {
    filas,
    integracion: await integracion.estado(),
    actualizadoEn: hoy().toISOString(),
  };
}
