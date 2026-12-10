import { randomInt, randomUUID } from "node:crypto";
import { and, eq, inArray, like } from "drizzle-orm";
import { ErrorDominio, fechaISO, hoy, hoyISO, type Prevalidacion } from "@/lib/contracts";
import { db, sql as cliente } from "@/lib/db";
import { hashOrden } from "@/lib/pagos/reglas";
import { consultas, ordenes, recibos } from "@/lib/pagos/schema";
import { vehiculos } from "@/lib/registro/schema";
import { tramites } from "@/lib/tramites";
import { tramitesTabla } from "@/lib/tramites/schema";
import { listaEspera, slots, turnosTabla } from "@/lib/turnos/schema";
import {
  cancelar,
  consumirQR,
  listarEspera,
  reprogramar,
  reservar,
} from "@/lib/turnos/service";

// Pruebas del motor de turnos contra la base real (escenario E5 y E6 del plan):
//   pnpm concurrencia
// Llama directo a la reserva atómica, sin HTTP ni antifraude. Cada trámite de prueba llega
// con el pago ya verificado: vehículo, prevalidación, orden pagada y recibo se siembran en
// las tablas de registro y pagos, porque el puerto de pagos no cobra sin pasar por el
// antifraude y 50 cobros seguidos lo dispararían. Todo lo sembrado se borra al terminar.

const SEDE = "quito-norte";
const SERVICIO = "rtv";
// Ciudadano del seed que no se usa en el guion de la demo.
const CEDULA_PRUEBA = "1700000084";
// Prefijo distinto en cada corrida: si una corrida anterior se cortó, sus placas no chocan.
const PREFIJO = `Z${letra()}${letra()}`;

const SLOTS_CREADOS: string[] = [];
const TRAMITES_CREADOS: string[] = [];
const PLACAS_CREADAS: string[] = [];
const fallos: string[] = [];

const base = hoy();
base.setHours(0, 0, 0, 0);

function letra(): string {
  return String.fromCodePoint(65 + randomInt(26));
}

function fechaConDias(dias: number): string {
  const fecha = new Date(base);
  fecha.setDate(fecha.getDate() + dias);
  return fechaISO(fecha);
}

async function crearSlot(fecha: string, hora: string, capacidad: number): Promise<string> {
  const id = `prueba:${fecha}:${hora}`;
  await db
    .insert(slots)
    .values({ id, sedeId: SEDE, servicio: SERVICIO, fecha, hora, capacidad, ocupados: 0 })
    .onConflictDoUpdate({ target: slots.id, set: { capacidad, ocupados: 0 } });
  SLOTS_CREADOS.push(id);
  return id;
}

let secuencia = 0;

function placaNueva(): string {
  secuencia += 1;
  return `${PREFIJO}-${String(1000 + secuencia)}`;
}

async function sembrarVehiculo(placa: string): Promise<void> {
  await db.insert(vehiculos).values({
    placa,
    vin: `9PRUEBA${placa.replace("-", "")}`.padEnd(17, "0"),
    municipioId: "quito",
    propietarioId: CEDULA_PRUEBA,
    anio: 2020,
    exento: false,
  });
  PLACAS_CREADAS.push(placa);
}

async function sembrarPagoVerificado(tramiteId: string): Promise<void> {
  const creadaEn = hoy().toISOString();
  const resultado: Prevalidacion = {
    tramiteId,
    items: [],
    totalUsd: 0,
    hayBloqueo: false,
    haySinRespuesta: false,
    requiereRtv: true,
    consultadoEn: creadaEn,
  };
  await db.insert(consultas).values({ tramiteId, resultado });
  const orden = { id: `orden-prueba-${randomUUID()}`, tramiteId, items: [], totalCentavos: 0, creadaEn };
  await db.insert(ordenes).values({ ...orden, hash: hashOrden(orden), estado: "pagada" });
  await db.insert(recibos).values({
    id: `recibo-prueba-${randomUUID()}`,
    ordenId: orden.id,
    tramiteId,
    totalCentavos: 0,
    pagadoEn: creadaEn,
    fecha: hoyISO(),
  });
}

async function tramitePagado(): Promise<{ tramiteId: string; placa: string }> {
  const placa = placaNueva();
  await sembrarVehiculo(placa);
  const creado = await tramites.crear({ placa, tipo: "renovacion", cedulaSolicitante: CEDULA_PRUEBA });
  TRAMITES_CREADOS.push(creado.id);
  await sembrarPagoVerificado(creado.id);
  await tramites.setEstado(creado.id, "prevalidado", "prueba");
  await tramites.setEstado(creado.id, "pagado", "prueba");
  return { tramiteId: creado.id, placa };
}

async function exigirCodigo(accion: () => Promise<unknown>, codigo: string): Promise<void> {
  try {
    await accion();
  } catch (e) {
    if (e instanceof ErrorDominio && e.codigo === codigo) return;
    throw e;
  }
  throw new Error(`Se esperaba el código ${codigo} y la operación fue aceptada`);
}

async function paso(nombre: string, fn: () => Promise<void>): Promise<void> {
  try {
    await fn();
    console.log(`OK  ${nombre}`);
  } catch (e) {
    const mensaje = e instanceof Error ? e.message : String(e);
    console.error(`FALLO ${nombre}: ${mensaje}`);
    fallos.push(nombre);
  }
}

async function probarConcurrencia(): Promise<void> {
  const capacidad = 10;
  const intentos = 50;
  const slotId = await crearSlot(fechaConDias(3), "00:01", capacidad);
  const preparados = await Promise.all(Array.from({ length: intentos }, () => tramitePagado()));

  const resultados = await Promise.allSettled(
    preparados.map(({ tramiteId }) =>
      reservar({ tramiteId, slotId }, "prueba", { sinAntifraude: true }),
    ),
  );
  const aceptados = resultados.filter((r) => r.status === "fulfilled").length;
  const agotados = resultados.filter(
    (r) =>
      r.status === "rejected" &&
      r.reason instanceof ErrorDominio &&
      r.reason.codigo === "CUPO_AGOTADO",
  ).length;
  const otro = resultados.find(
    (r): r is PromiseRejectedResult =>
      r.status === "rejected" && !(r.reason instanceof ErrorDominio && r.reason.codigo === "CUPO_AGOTADO"),
  );
  const [slot] = await db.select({ ocupados: slots.ocupados }).from(slots).where(eq(slots.id, slotId));

  console.log(
    `    concurrencia: intentos=${intentos} aceptados=${aceptados} cupo_agotado=${agotados} ocupados=${slot?.ocupados} capacidad=${capacidad}`,
  );
  if (otro) throw new Error(`una reserva falló por otra causa: ${otro.reason instanceof Error ? otro.reason.message : otro.reason}`);
  if (aceptados !== capacidad || agotados !== intentos - capacidad || slot?.ocupados !== capacidad) {
    throw new Error("la reserva de cupos no fue atómica bajo concurrencia");
  }
}

// Una placa solo puede tener un trámite abierto (índice único en tramites), así que el
// duplicado posible es reservar otra vez para el mismo vehículo.
async function probarDuplicadoPlaca(): Promise<void> {
  const slotA = await crearSlot(fechaConDias(4), "00:21", 2);
  const slotB = await crearSlot(fechaConDias(4), "00:22", 2);
  const { tramiteId } = await tramitePagado();

  await reservar({ tramiteId, slotId: slotA }, "prueba", { sinAntifraude: true });
  await exigirCodigo(
    () => reservar({ tramiteId, slotId: slotB }, "prueba", { sinAntifraude: true }),
    "TURNO_DUPLICADO",
  );
}

async function probarPagoNoVerificado(): Promise<void> {
  const slotId = await crearSlot(fechaConDias(5), "00:31", 2);
  const placa = placaNueva();
  await sembrarVehiculo(placa);
  const creado = await tramites.crear({ placa, tipo: "renovacion", cedulaSolicitante: CEDULA_PRUEBA });
  TRAMITES_CREADOS.push(creado.id);
  await exigirCodigo(
    () => reservar({ tramiteId: creado.id, slotId }, "prueba", { sinAntifraude: true }),
    "PAGO_NO_VERIFICADO",
  );
}

async function probarQRDeUnSoloUso(): Promise<void> {
  const slotId = await crearSlot(hoyISO(), "23:59", 5);
  const { tramiteId, placa } = await tramitePagado();
  const turno = await reservar({ tramiteId, slotId }, "prueba", { sinAntifraude: true });

  const primera = await consumirQR(turno.qr, placa, SERVICIO, "operador-prueba");
  if (primera.turnoId !== turno.id) throw new Error("el QR no devolvió el turno esperado");

  await exigirCodigo(
    () => consumirQR(turno.qr, placa, SERVICIO, "operador-prueba"),
    "TOKEN_INVALIDO_O_CONSUMIDO",
  );
}

async function probarLimiteReprogramaciones(): Promise<void> {
  const destino = [
    await crearSlot(fechaConDias(7), "00:41", 2),
    await crearSlot(fechaConDias(7), "00:42", 2),
    await crearSlot(fechaConDias(7), "00:43", 2),
  ];
  const { tramiteId } = await tramitePagado();
  let turno = await reservar({ tramiteId, slotId: destino[0] }, "prueba", { sinAntifraude: true });

  turno = await reprogramar(turno.id, destino[1], "prueba");
  turno = await reprogramar(turno.id, destino[2], "prueba");

  await exigirCodigo(
    () => reprogramar(turno.id, destino[0], "prueba"),
    "REPROGRAMACIONES_AGOTADAS",
  );
  if (turno.reprogramaciones !== 2) {
    throw new Error(`se esperaban 2 reprogramaciones y hay ${turno.reprogramaciones}`);
  }
}

async function probarPromocionDeEspera(): Promise<void> {
  const slotId = await crearSlot(fechaConDias(8), "00:51", 1);
  const titular = await tramitePagado();
  const espera = await tramitePagado();

  const turno = await reservar({ tramiteId: titular.tramiteId, slotId }, "prueba", { sinAntifraude: true });
  await listarEspera(
    espera.tramiteId,
    { sedeId: SEDE, fecha: fechaConDias(8), servicio: SERVICIO },
    "prueba",
  );

  await cancelar(turno.id, "prueba");

  const [promovido] = await db
    .select({ tramiteId: turnosTabla.tramiteId })
    .from(turnosTabla)
    .where(and(inArray(turnosTabla.slotId, [slotId]), eq(turnosTabla.estado, "vigente")));
  if (promovido?.tramiteId !== espera.tramiteId) {
    throw new Error("el primer turno de la lista de espera no fue promovido");
  }

  const restantes = await db
    .select({ id: listaEspera.id })
    .from(listaEspera)
    .where(inArray(listaEspera.tramiteId, [espera.tramiteId]));
  if (restantes.length !== 0) throw new Error("la entrada promovida sigue en la lista de espera");
}

// Borra lo sembrado: turnos y cupos de prueba (también los de una corrida cortada), pagos,
// trámites (el historial cae en cascada) y vehículos. La bitácora no se toca: es de solo inserción.
async function limpiar(): Promise<void> {
  await db.delete(turnosTabla).where(like(turnosTabla.slotId, "prueba:%"));
  await db.delete(slots).where(like(slots.id, "prueba:%"));
  if (TRAMITES_CREADOS.length > 0) {
    await db.delete(listaEspera).where(inArray(listaEspera.tramiteId, TRAMITES_CREADOS));
    await db.delete(recibos).where(inArray(recibos.tramiteId, TRAMITES_CREADOS));
    await db.delete(ordenes).where(inArray(ordenes.tramiteId, TRAMITES_CREADOS));
    await db.delete(consultas).where(inArray(consultas.tramiteId, TRAMITES_CREADOS));
    await db.delete(tramitesTabla).where(inArray(tramitesTabla.id, TRAMITES_CREADOS));
  }
  if (PLACAS_CREADAS.length > 0) {
    await db.delete(vehiculos).where(inArray(vehiculos.placa, PLACAS_CREADAS));
  }
}

async function main(): Promise<void> {
  console.log(`Prueba de turnos con DEMO_FECHA=${process.env.DEMO_FECHA ?? "(sin definir)"} y placas ${PREFIJO}-*`);
  await paso("50 reservas concurrentes con 10 cupos", probarConcurrencia);
  await paso("turno duplicado por vehículo", probarDuplicadoPlaca);
  await paso("reserva sin pago verificado", probarPagoNoVerificado);
  await paso("QR de un solo uso", probarQRDeUnSoloUso);
  await paso("límite de reprogramaciones", probarLimiteReprogramaciones);
  await paso("promoción de la lista de espera", probarPromocionDeEspera);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await limpiar().catch((e) => {
      console.error("No se pudo limpiar los datos de prueba", e);
      process.exitCode = 1;
    });
    if (fallos.length > 0) {
      console.error(`\n${fallos.length} prueba(s) fallaron`);
      process.exitCode = 1;
    } else {
      console.log("\nOK: todas las pruebas de turnos pasaron");
    }
    await cliente.end();
  });
