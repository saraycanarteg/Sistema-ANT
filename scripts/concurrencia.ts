import { and, eq, inArray } from "drizzle-orm";
import { ErrorDominio, fechaISO, hoy, hoyISO } from "@/lib/contracts";
import { db, sql as cliente } from "@/lib/db";
import { tramites } from "@/lib/tramites";
import { listaEspera, slots, turnosTabla } from "@/lib/turnos/schema";
import {
  cancelar,
  consumirQR,
  listarEspera,
  reprogramar,
  reservar,
} from "@/lib/turnos/service";

const SEDE = "quito-norte";
const SERVICIO = "rtv";
const CREADOS: string[] = [];
const fallos: string[] = [];

const base = hoy();
base.setHours(0, 0, 0, 0);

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
    .onConflictDoNothing();
  CREADOS.push(id);
  return id;
}

let secuencia = 0;

async function tramitePagado(placa?: string): Promise<string> {
  secuencia += 1;
  const numero = String(1000 + secuencia).padStart(4, "0");
  const creado = await tramites.crear({
    placa: placa ?? `TST-${numero}`,
    tipo: "renovacion",
    cedulaSolicitante: "1700000019",
  });
  await tramites.setEstado(creado.id, "prevalidado", "prueba");
  await tramites.setEstado(creado.id, "pagado", "prueba");
  return creado.id;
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
  const ids = await Promise.all(Array.from({ length: intentos }, () => tramitePagado()));

  const resultados = await Promise.allSettled(
    ids.map((tramiteId) =>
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

  console.log(
    `    concurrencia: intentos=${intentos} aceptados=${aceptados} cupo_agotado=${agotados} capacidad=${capacidad}`,
  );
  if (aceptados !== capacidad || agotados !== intentos - capacidad) {
    throw new Error("la reserva de cupos no fue atómica bajo concurrencia");
  }
}

async function probarDuplicadoPlaca(): Promise<void> {
  const slotA = await crearSlot(fechaConDias(4), "00:21", 2);
  const slotB = await crearSlot(fechaConDias(4), "00:22", 2);
  const placa = "DUP-1234";
  const primero = await tramitePagado(placa);
  const segundo = await tramitePagado(placa);

  await reservar({ tramiteId: primero, slotId: slotA }, "prueba", { sinAntifraude: true });
  await exigirCodigo(
    () => reservar({ tramiteId: segundo, slotId: slotB }, "prueba", { sinAntifraude: true }),
    "TURNO_DUPLICADO",
  );
}

async function probarPagoNoVerificado(): Promise<void> {
  const slotId = await crearSlot(fechaConDias(5), "00:31", 2);
  const creado = await tramites.crear({
    placa: "PAG-1000",
    tipo: "renovacion",
    cedulaSolicitante: "1700000019",
  });
  await exigirCodigo(
    () => reservar({ tramiteId: creado.id, slotId }, "prueba", { sinAntifraude: true }),
    "PAGO_NO_VERIFICADO",
  );
}

async function probarQRDeUnSoloUso(): Promise<void> {
  const slotId = await crearSlot(hoyISO(), "23:59", 5);
  const placa = "QRX-1000";
  const tramiteId = await tramitePagado(placa);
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
  const tramiteId = await tramitePagado("REP-1000");
  let turno = await reservar(
    { tramiteId, slotId: destino[0] },
    "prueba",
    { sinAntifraude: true },
  );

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
  const titular = await tramitePagado("ESP-1000");
  const espera = await tramitePagado("ESP-1001");

  const turno = await reservar(
    { tramiteId: titular, slotId },
    "prueba",
    { sinAntifraude: true },
  );
  await listarEspera(
    espera,
    { sedeId: SEDE, fecha: fechaConDias(8), servicio: SERVICIO },
    "prueba",
  );

  await cancelar(turno.id, "prueba");

  const [promovido] = await db
    .select({ tramiteId: turnosTabla.tramiteId })
    .from(turnosTabla)
    .where(and(inArray(turnosTabla.slotId, [slotId]), eq(turnosTabla.estado, "vigente")));
  if (promovido?.tramiteId !== espera) {
    throw new Error("el primer turno de la lista de espera no fue promovido");
  }

  const restantes = await db
    .select({ id: listaEspera.id })
    .from(listaEspera)
    .where(inArray(listaEspera.tramiteId, [espera]));
  if (restantes.length !== 0) throw new Error("la entrada promovida sigue en la lista de espera");
}

async function limpiar(): Promise<void> {
  if (CREADOS.length > 0) {
    await db.delete(turnosTabla).where(inArray(turnosTabla.slotId, CREADOS));
    await db.delete(listaEspera).where(inArray(listaEspera.fecha, [fechaConDias(8)]));
    await db.delete(slots).where(inArray(slots.id, CREADOS));
  }
}

async function main(): Promise<void> {
  await paso("50 reservas concurrentes con 10 cupos", probarConcurrencia);
  await paso("turno duplicado por placa", probarDuplicadoPlaca);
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
