import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { antifraude } from "@/lib/antifraude";
import { registro } from "@/lib/registro";
import { tramites } from "@/lib/tramites";
import { conectar } from "@/lib/servicios";
import { ErrorDominio, MUNICIPIOS, hoy, hoyISO, type EstadoTramite, type Fuente, type ItemPrevalidacion, type OrdenPago, type Prevalidacion, type PuertoPagos, type Recibo, type Sesion } from "@/lib/contracts";
import { consultarFuente, FUENTES } from "@/lib/externos";
import { avisos, consultas, fuentes, obligaciones, ordenes, recibos } from "./schema";
import { calcularCalendario, cobrables, hashOrden, resumir, totalCentavos } from "./reglas";

const ahora = () => hoy().toISOString();
type OrdenConItems = OrdenPago & { items: ItemPrevalidacion[] };
type OrdenFila = typeof ordenes.$inferSelect;
type ReciboFila = typeof recibos.$inferSelect;
const vistaOrden = (o: OrdenFila): OrdenConItems => ({ id: o.id, tramiteId: o.tramiteId, totalUsd: o.totalCentavos / 100, hash: o.hash, estado: o.estado, creadaEn: o.creadaEn, items: o.items });
const vistaRecibo = (r: ReciboFila): Recibo => ({ id: r.id, ordenId: r.ordenId, tramiteId: r.tramiteId, totalUsd: r.totalCentavos / 100, pagadoEn: r.pagadoEn });

async function obtenerTramite(id: string) {
  const t = await tramites.get(id);
  if (!t) throw new ErrorDominio("RECURSO_NO_ENCONTRADO", "Trámite no encontrado");
  return t;
}
async function obtenerVehiculo(placa: string) {
  const v = await registro.vehiculo(placa);
  if (!v) throw new ErrorDominio("RECURSO_NO_ENCONTRADO", "Vehículo no encontrado");
  return v;
}
export async function verificarAcceso(tramiteId: string, sesion: Sesion) {
  const t = await obtenerTramite(tramiteId);
  if (sesion.roles.includes("ciudadano") && t.cedulaSolicitante !== sesion.cedula) {
    throw new ErrorDominio("ACCESO_DENEGADO", "El trámite pertenece a otro ciudadano");
  }
  return t;
}
// Otro módulo es dueño de los estados. Repetir una transición ya realizada es inocuo.
async function cambiarEstado(id: string, estado: EstadoTramite, actor: string, motivo: string) {
  if ((await obtenerTramite(id)).estado === estado) return;
  try { await tramites.setEstado(id, estado, actor, motivo); }
  catch (e) { if ((await obtenerTramite(id)).estado !== estado) throw e; }
}
async function prevalidar(tramiteId: string): Promise<Prevalidacion> {
  const t = await obtenerTramite(tramiteId);
  const v = await obtenerVehiculo(t.placa);
  const [anterior] = await db.select().from(consultas).where(eq(consultas.tramiteId, tramiteId));
  if (!["iniciado", "prevalidacion_pendiente"].includes(t.estado)) {
    if (anterior) return anterior.resultado;
    throw new ErrorDominio("TRANSICION_INVALIDA", "El trámite no está en una etapa de prevalidación");
  }
  const [fixture] = await db.select().from(obligaciones).where(eq(obligaciones.placa, v.placa));
  if (!fixture) throw new ErrorDominio("RECURSO_NO_ENCONTRADO", "No hay datos simulados para el vehículo");
  const configs = await db.select().from(fuentes);
  // En un reintento se conservan respuestas válidas y solo se consulta lo pendiente de respuesta.
  const previo = t.estado === "prevalidacion_pendiente" ? anterior?.resultado : undefined;
  const pendientes = previo ? new Set(previo.items.filter(i => i.estado === "sin_respuesta").map(i => i.fuente)) : new Set(FUENTES);
  const resultados = await Promise.all(FUENTES.map(async f => pendientes.has(f)
    ? consultarFuente(f, v, configs.find(c => c.fuente === f), fixture.items)
    : (previo?.items.filter(i => i.fuente === f && i.estado !== "sin_respuesta" && i.detalle !== "Multa por calendarización (demo)") ?? [])));
  const items = resultados.flat();
  const calendario = calcularCalendario(v, hoy());
  if (calendario.multaRezagoUsd > 0) items.push({ concepto: "multa", fuente: "MUNICIPIO", estado: "pendiente", valorUsd: calendario.multaRezagoUsd, detalle: "Multa por calendarización (demo)", entidad: MUNICIPIOS[v.municipioId].entidadTransito });
  const resultado = resumir(tramiteId, v, items, hoy());
  const estado = resultado.hayBloqueo ? "bloqueado" : resultado.haySinRespuesta ? "prevalidacion_pendiente" : "prevalidado";
  // Se serializan escrituras de prevalidación y se evita que un resultado atrasado sobrescriba uno final.
  const guardado = await db.transaction(async tx => {
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`prevalidacion:${tramiteId}`}))`);
    const [actual] = await tx.select().from(consultas).where(eq(consultas.tramiteId, tramiteId));
    if (actual && !actual.resultado.haySinRespuesta && (previo || !anterior || !anterior.resultado.hayBloqueo)) return { resultado: actual.resultado, nuevo: false };
    await tx.insert(consultas).values({ tramiteId, resultado }).onConflictDoUpdate({ target: consultas.tramiteId, set: { resultado } });
    if (previo?.haySinRespuesta && !resultado.haySinRespuesta) {
      await tx.insert(avisos).values({ id: randomUUID(), tramiteId, canal: "correo", mensaje: "Las fuentes externas ya respondieron. Consulta el estado de tu trámite.", en: ahora() });
    }
    return { resultado, nuevo: true };
  });
  const final = guardado.resultado;
  const destino = final.hayBloqueo ? "bloqueado" : final.haySinRespuesta ? "prevalidacion_pendiente" : "prevalidado";
  // No se inventan transiciones: las define el contrato congelado de Pablo.
  if ((await obtenerTramite(tramiteId)).estado !== destino) await cambiarEstado(tramiteId, destino, "sistema-pagos", estado);
  if (guardado.nuevo) await audit.emit({ tramiteId, tipo: "PREVALIDACION", actor: "sistema-pagos", datos: { estado: destino, haySinRespuesta: final.haySinRespuesta, hayBloqueo: final.hayBloqueo } });
  return final;
}

export async function crearOrden(tramiteId: string, sesion: Sesion): Promise<OrdenConItems> {
  const t = await verificarAcceso(tramiteId, sesion);
  const [existente] = await db.select().from(ordenes).where(eq(ordenes.tramiteId, tramiteId));
  if (existente) return vistaOrden(existente);
  if (t.estado === "bloqueado") throw new ErrorDominio("BLOQUEO_VIGENTE", "Regulariza el bloqueo antes de pagar");
  if (t.estado === "prevalidacion_pendiente") throw new ErrorDominio("PREVALIDACION_PENDIENTE", "Faltan respuestas de las fuentes externas");
  if (t.estado !== "prevalidado") throw new ErrorDominio("TRANSICION_INVALIDA", "El trámite debe estar prevalidado");
  const [consulta] = await db.select().from(consultas).where(eq(consultas.tramiteId, tramiteId));
  if (!consulta || consulta.resultado.haySinRespuesta) throw new ErrorDominio("PREVALIDACION_PENDIENTE", "Prevalidación incompleta");
  if (consulta.resultado.hayBloqueo) throw new ErrorDominio("BLOQUEO_VIGENTE", "Existe un bloqueo pendiente");
  const items = cobrables(consulta.resultado.items);
  const base = { id: randomUUID(), tramiteId, items, totalCentavos: totalCentavos(items), creadaEn: ahora() };
  const [creada] = await db.insert(ordenes).values({ ...base, hash: hashOrden(base), estado: "pendiente" }).onConflictDoNothing().returning();
  if (creada) {
    await audit.emit({ tramiteId, tipo: "ORDEN_PAGO_CREADA", actor: sesion.usuarioId, datos: { ordenId: creada.id, totalUsd: creada.totalCentavos / 100 } });
    return vistaOrden(creada);
  }
  const [repetida] = await db.select().from(ordenes).where(eq(ordenes.tramiteId, tramiteId));
  if (!repetida) throw new ErrorDominio("ERROR_INTERNO", "No se pudo crear la orden");
  return vistaOrden(repetida);
}

export async function pagarOrden(id: string, sesion: Sesion, ip: string, deviceId?: string, optIn?: { sms?: boolean; whatsapp?: boolean }): Promise<Recibo> {
  const [orden] = await db.select().from(ordenes).where(eq(ordenes.id, id));
  if (!orden) throw new ErrorDominio("RECURSO_NO_ENCONTRADO", "Orden no encontrada");
  const t = await verificarAcceso(orden.tramiteId, sesion);
  const [previo] = await db.select().from(recibos).where(eq(recibos.ordenId, id));
  if (!previo) {
    if (t.estado !== "prevalidado") throw new ErrorDominio("TRANSICION_INVALIDA", "El trámite no está habilitado para pagar");
  }
  const { recibo, nuevo } = await db.transaction(async tx => {
    const [actual] = await tx.select().from(ordenes).where(eq(ordenes.id, id)).for("update");
    if (!actual || hashOrden(actual) !== actual.hash || totalCentavos(actual.items) !== actual.totalCentavos) throw new ErrorDominio("PAGO_NO_VERIFICADO", "La orden no supera la verificación de integridad");
    const [existente] = await tx.select().from(recibos).where(eq(recibos.ordenId, id));
    if (existente) return { recibo: existente, nuevo: false };
    if (actual.estado !== "pendiente") throw new ErrorDominio("PAGO_NO_VERIFICADO", "Orden sin recibo verificable");
    if (!(await antifraude.evaluar({ accion: "pago", ip, deviceId, cedula: sesion.cedula })).permitido) throw new ErrorDominio("LIMITE_TASA_EXCEDIDO", "Operación rechazada por el control antifraude");
    const [r] = await tx.insert(recibos).values({ id: randomUUID(), ordenId: id, tramiteId: actual.tramiteId, totalCentavos: actual.totalCentavos, pagadoEn: ahora(), fecha: hoyISO() }).returning();
    await tx.update(ordenes).set({ estado: "pagada" }).where(eq(ordenes.id, id));
    const canales: ("correo" | "sms" | "whatsapp")[] = ["correo", ...(optIn?.sms ? ["sms" as const] : []), ...(optIn?.whatsapp ? ["whatsapp" as const] : [])];
    await tx.insert(avisos).values(canales.map(canal => ({ id: randomUUID(), tramiteId: actual.tramiteId, canal, mensaje: "Pago confirmado. Ya puedes reservar tu turno.", en: ahora() })));
    return { recibo: r, nuevo: true };
  });
  // El recibo se confirma primero; si el puerto externo falla, repetir el pago recupera el estado sin cobrar otra vez.
  if ((await obtenerTramite(orden.tramiteId)).estado === "prevalidado") await cambiarEstado(orden.tramiteId, "pagado", sesion.usuarioId, "Recibo de pago verificado");
  if (nuevo) await audit.emit({ tramiteId: orden.tramiteId, tipo: "PAGO_CONFIRMADO", actor: sesion.usuarioId, datos: { ordenId: id, reciboId: recibo.id, totalUsd: recibo.totalCentavos / 100 } });
  return vistaRecibo(recibo);
}

async function estaPagado(tramiteId: string) {
  const [r] = await db.select({ id: recibos.id }).from(recibos).innerJoin(ordenes, eq(recibos.ordenId, ordenes.id)).where(and(eq(recibos.tramiteId, tramiteId), eq(ordenes.estado, "pagada")));
  return Boolean(r);
}
async function listarDelDia(fecha: string) {
  const filas = await db.select().from(recibos).where(eq(recibos.fecha, fecha));
  return filas.map(r => ({ tramiteId: r.tramiteId, en: r.pagadoEn, estado: "pagado" }));
}
export async function recaudacionDia(fecha: string) {
  const filas = await db.select().from(recibos).where(eq(recibos.fecha, fecha));
  return { fecha, totalUsd: filas.reduce((s, r) => s + r.totalCentavos, 0) / 100, cantidad: filas.length, recibos: filas.map(vistaRecibo), fuentes: await db.select().from(fuentes) };
}
export async function configurarFuente(fuente: Fuente, caida: boolean, actor: string, latenciaMs?: number) {
  const [f] = await db.insert(fuentes).values({ fuente, caida, latenciaMs: latenciaMs ?? 100 }).onConflictDoUpdate({ target: fuentes.fuente, set: { caida, ...(latenciaMs === undefined ? {} : { latenciaMs }) } }).returning();
  await audit.emit({ tipo: "FUENTE_CONFIGURADA", actor, datos: { fuente, caida, latenciaMs: f.latenciaMs } });
  return f;
}

// Puerto congelado: no cambia ninguna de las cuatro firmas compartidas.
// prevalidar consulta cinco fuentes externas (hasta 2 s cada una, en paralelo): más margen.
export const pagos: PuertoPagos = conectar("pagos", { prevalidar, estaPagado, async calendario(placa) { return calcularCalendario(await obtenerVehiculo(placa), hoy()); }, listarDelDia }, { timeoutMs: 8000 });
