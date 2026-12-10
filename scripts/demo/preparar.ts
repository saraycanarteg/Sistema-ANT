// Deja la base lista para la presentación (guion v5): pnpm demo:preparar
// Correr después de arrancar la app (pnpm demo o pnpm servicios ya reinician la base) y antes de
// abrir las sesiones. Usa los mismos servicios que la app, sin escribir tablas a mano, así la
// bitácora, la conciliación y la línea de tiempo muestran un recorrido real.
//
//   Alexander T. → PDC-3007 (Ana) en bloqueo, para la pestaña preparada.
//   Alexander    → PDD-4008 (Ana) prevalidado y sin pagar: «Primero paga la orden».
//   Carlos/Pablo → PDF-6006 (Bruno) pagado con turno de RTV para hoy. En vivo: check-in como
//                  operador.mixto, re-revisión, segregación en ventanilla y cierre con el SUIT caído.
//   Pablo/Kenned → PDA-1005 (Ana) con RTV aprobada por rtv1: lo cierra ventanilla1.
//   Kenned       → solicitud de eliminación de Bruno y alertas «Ráfaga desde una IP» y
//                  «Cédula repetida».
import { antifraude } from "@/lib/antifraude";
import { hoyISO, type EstadoTramite, type Sesion, type TurnoConQR } from "@/lib/contracts";
import { db } from "@/lib/db";
import { crearOrden, pagarOrden, pagos } from "@/lib/pagos";
import { registrarSolicitud } from "@/lib/privacidad";
import { checkinRtv, recibirResultadoRtv } from "@/lib/rtv/service";
import { tramites } from "@/lib/tramites";
import { slots } from "@/lib/turnos/schema";
import { listarSedes, listarSlots, reservar } from "@/lib/turnos/service";

const CIUDADANOS = {
  ana: { usuarioId: "c1", cedula: "1700000019", nombre: "Ana Demo" },
  bruno: { usuarioId: "c2", cedula: "1700000027", nombre: "Bruno Prueba" },
};
type Ciudadano = (typeof CIUDADANOS)[keyof typeof CIUDADANOS];

// Cédula que no está registrada: la usa el «bot» de las alertas (guion, Antes de subir).
const CEDULA_BOT = "1700000092";
// IPs de documentación (RFC 5737). El bot no sale desde la IP de los presentadores, así sus
// alertas no bloquean los ingresos de la demo durante un minuto.
const IP_BOT = "203.0.113.66";
let ipSiguiente = 10;
const nuevaIp = () => `198.51.100.${ipSiguiente++}`;

function sesionDe(c: Ciudadano): Sesion {
  return { ...c, roles: ["ciudadano"], mfa: false, expiraEn: new Date(Date.now() + 600_000).toISOString() };
}

const pad = (n: number) => String(n).padStart(2, "0");

// Un horario de RTV de hoy que todavía no haya pasado; el check-in exige un turno de hoy.
// Si ya cerró la sede (ensayo de noche), abre una franja extra para los próximos minutos.
async function horarioDeHoy(tramiteId: string): Promise<string> {
  const sedes = await listarSedes(tramiteId);
  const sede = sedes.find((s) => s.id === "quito-norte") ?? sedes[0];
  if (!sede) throw new Error(`El trámite ${tramiteId} no tiene sedes disponibles`);
  const libres = (await listarSlots({ sedeId: sede.id, fecha: hoyISO(), servicio: "rtv" })).filter(
    (s) => s.ocupados < s.capacidad,
  );
  if (libres[0]) return libres[0].id;

  const ahora = new Date();
  ahora.setMinutes(ahora.getMinutes() + 2);
  const hora = ahora.getHours() === 0 ? "23:59" : `${pad(ahora.getHours())}:${pad(ahora.getMinutes())}`;
  const id = `${sede.id}:rtv:${hoyISO()}:${hora}`;
  await db
    .insert(slots)
    .values({ id, sedeId: sede.id, servicio: "rtv", fecha: hoyISO(), hora, capacidad: 10, ocupados: 0 })
    .onConflictDoNothing();
  console.warn(`  ! La sede ya cerró por hoy: se abrió una franja de ensayo a las ${hora}.`);
  return id;
}

const SITUACION = { en_mes: "en su mes", adelantado: "adelantada", atrasado: "atrasada" } as const;

async function prevalidado(placa: string, c: Ciudadano, esperado: EstadoTramite): Promise<string> {
  const t = await tramites.crear({ placa, tipo: "renovacion", cedulaSolicitante: c.cedula });
  const p = await pagos.prevalidar(t.id);
  const estado = (await tramites.get(t.id))?.estado;
  if (estado !== esperado) {
    throw new Error(`${placa} quedó en "${estado}" tras la prevalidación; se esperaba "${esperado}" (¿una fuente sigue caída?)`);
  }
  // El calendario depende de DEMO_FECHA: en diciembre ninguna placa está en su mes (0 = noviembre).
  const cal = await pagos.calendario(placa);
  const total = p.items.filter((i) => i.estado === "pendiente" && i.valorUsd > 0).reduce((a, i) => a + i.valorUsd, 0);
  calendario.push(
    `  ${placa}  ${SITUACION[cal.situacion]}${cal.multaRezagoUsd ? ` (multa de calendarización USD ${cal.multaRezagoUsd})` : ""} · por pagar USD ${total}`,
  );
  return t.id;
}

const calendario: string[] = [];

async function hastaTurno(placa: string, c: Ciudadano): Promise<{ tramiteId: string; turno: TurnoConQR }> {
  const sesion = sesionDe(c);
  const tramiteId = await prevalidado(placa, c, "prevalidado");
  const orden = await crearOrden(tramiteId, sesion);
  const ip = nuevaIp();
  await pagarOrden(orden.id, sesion, ip, `prep-${placa}`);
  // Sin antifraude: es preparación, y así no gasta el cupo de reservas que Ana usa en vivo.
  const turno = await reservar({ tramiteId, slotId: await horarioDeHoy(tramiteId) }, c.usuarioId, {
    ip,
    deviceId: `prep-${placa}`,
    cedula: c.cedula,
    sinAntifraude: true,
  });
  console.log(`  ${placa}: pagado y con turno de RTV ${turno.fecha} ${turno.hora}`);
  return { tramiteId, turno };
}

async function main() {
  if (!process.env.DEMO_FECHA) throw new Error("Falta DEMO_FECHA en .env: la demo corre en 2026-06-15");
  console.log(`Preparando la demo del ${hoyISO()} (guion v5)…\n`);

  console.log("Alexander T. y Alexander · pestañas preparadas");
  const bloqueo = await prevalidado("PDC-3007", CIUDADANOS.ana, "bloqueado");
  console.log("  PDC-3007: bloqueado (entidad, motivo y siguiente paso)");
  const sinPagar = await prevalidado("PDD-4008", CIUDADANOS.ana, "prevalidado");
  console.log("  PDD-4008: prevalidado y sin pagar");

  console.log("\nCarlos y Pablo · PDF-6006 de Bruno");
  const pdf = await hastaTurno("PDF-6006", CIUDADANOS.bruno);

  console.log("\nPablo y Kenned · PDA-1005 de Ana");
  const pda = await hastaTurno("PDA-1005", CIUDADANOS.ana);
  // rtv1 y no operador.mixto: así ventanilla1 puede cerrarlo sin chocar con la segregación.
  await checkinRtv({ token: pda.turno.qr, placa: "PDA-1005" }, "p-rtv1");
  const resultado = await recibirResultadoRtv(pda.turno.id, "p-rtv1");
  if (resultado.resultado !== "aprobada") {
    throw new Error(`PDA-1005: la RTV salió "${resultado.resultado}", se esperaba aprobada`);
  }
  console.log("  PDA-1005: check-in y RTV aprobada por rtv1");

  console.log("\nKenned · privacidad y antifraude");
  await registrarSolicitud({
    cedula: CIUDADANOS.bruno.cedula,
    correo: "bruno.prueba@correo.example",
    tipo: "eliminacion",
    detalle: "Ya vendí el vehículo y pido que eliminen mis datos personales.",
  });
  console.log("  Solicitud de eliminación de Bruno registrada");

  // 7 pedidos de código con la misma cédula desde la misma IP: el 4.º supera 3 por cédula en
  // 10 min («Cédula repetida») y el 6.º supera 5 por IP en 1 min («Ráfaga desde una IP»).
  const alertas = new Set<string>();
  for (let i = 0; i < 7; i++) {
    const r = await antifraude.evaluar({ accion: "otp", ip: IP_BOT, cedula: CEDULA_BOT });
    if (r.alertaId) alertas.add(r.alertaId);
  }
  console.log(
    alertas.size >= 2
      ? "  Alertas «Cédula repetida» y «Ráfaga desde una IP» creadas"
      : `  ! Se esperaban 2 alertas y salieron ${alertas.size}: revisar Auditoría › Alertas`,
  );

  console.log(`
Listo. Copia esto en la nota de la presentación:

  PDF-6006 (Bruno)
    Código QR:     ${pdf.turno.qr}
    ID trámite:    ${pdf.tramiteId}
  PDA-1005 (Ana)   ${pda.tramiteId}
  PDC-3007 (Ana)   ${bloqueo}   → /tramite/${bloqueo}
  PDD-4008 (Ana)   ${sinPagar}   → /tramite/${sinPagar}/turno

  Kenned: alertas en Auditoría › Alertas y la solicitud de Bruno en Privacidad.

Calendario del ${hoyISO()} (lo que verá cada placa al prevalidar):
${calendario.join("\n")}

PDE-5005 y PDB-2003 se crean en vivo. No ensayen sobre estos datos: el ensayo los consume.
Para repetir: pnpm db:reset (o reiniciar pnpm demo) y otra vez pnpm demo:preparar.`);
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(`\nNo se pudo preparar la demo: ${e instanceof Error ? e.message : e}`);
    console.error("¿La base está recién reiniciada? El script necesita empezar sin trámites.");
    process.exit(1);
  });
