import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { CLAVE_PERSONAL_DEMO, OTP_DEMO } from "@/lib/contracts/seed";

// Prueba de aislamiento con servicios separados (pnpm servicios). Apaga un servicio a la vez
// y comprueba que solo sus rutas responden 503 y que el resto sigue atendiendo:
// - pagos caído: el calendario da 503 y la conciliación (que lo consulta) también; RTV,
//   turnos y la bitácora siguen.
// - identidad caída: no se puede ingresar, pero quien ya tenía sesión sigue trabajando con
//   la sesión de respaldo (JWT) y /api/auth/me la devuelve con degradada: true.
// - auditoría caída: el ingreso sigue (antifraude falla abierto) y el evento espera en cola;
//   al volver, la bitácora lo recibe y sigue íntegra.
// Uso: BASE_URL=http://localhost:3000 pnpm servicios:caida

const BASE_URL = process.env.BASE_URL ?? "http://localhost:3000";

type Respuesta = { status: number; json: Record<string, unknown> | null };

async function llamar(metodo: string, ruta: string, cookie?: string, cuerpo?: unknown): Promise<Respuesta> {
  const headers: Record<string, string> = {};
  if (cookie) headers.Cookie = cookie;
  if (cuerpo !== undefined) headers["Content-Type"] = "application/json";
  const res = await fetch(`${BASE_URL}${ruta}`, {
    method: metodo,
    headers,
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
    redirect: "manual",
  });
  const json = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  return { status: res.status, json };
}

const codigo = (r: Respuesta) => (r.json?.error as { codigo?: string } | undefined)?.codigo;

async function ingresar(cuerpoOtp: Record<string, string>, identificador: string): Promise<string> {
  const otp = await llamar("POST", "/api/auth/otp", undefined, cuerpoOtp);
  assert.equal(otp.status, 200, `OTP de ${identificador}: ${otp.status} ${codigo(otp) ?? ""}`);
  const res = await fetch(`${BASE_URL}/api/auth/verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identificador, codigo: OTP_DEMO }),
  });
  assert.equal(res.status, 200, `verify de ${identificador}: ${res.status}`);
  return (res.headers.get("set-cookie") ?? "").split(";")[0];
}

// Docker desde su ruta de instalación, no desde el PATH (que cualquiera podría anteponer).
// DOCKER_BIN permite indicar otra ruta.
const DOCKER = [
  process.env.DOCKER_BIN,
  String.raw`C:\Program Files\Docker\Docker\resources\bin\docker.exe`,
  "/usr/local/bin/docker",
  "/usr/bin/docker",
].find((ruta) => ruta && existsSync(ruta));

function compose(...args: string[]) {
  if (!DOCKER) throw new Error("No se encontró docker: define DOCKER_BIN con su ruta completa");
  execFileSync(DOCKER, ["compose", "--profile", "servicios", ...args], { stdio: "ignore" });
}

const pausa = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Repite consultar() cada segundo hasta que listo() se cumpla o se acaben los intentos.
async function reintentar<T>(consultar: () => Promise<T>, listo: (v: T) => boolean, intentos: number): Promise<T> {
  const valor = await consultar();
  if (listo(valor) || intentos <= 1) return valor;
  await pausa(1000);
  return reintentar(consultar, listo, intentos - 1);
}

async function salud(): Promise<Record<string, string>> {
  const r = await llamar("GET", "/api/salud");
  return (r.json?.servicios as Record<string, string> | undefined) ?? {};
}

async function esperar(servicio: string, estado: "arriba" | "caido") {
  const final = await reintentar(salud, (s) => s[servicio] === estado, 60);
  if (final[servicio] !== estado) throw new Error(`${servicio} no quedó ${estado} en 60 s`);
}

async function conServicioCaido(servicio: string, prueba: () => Promise<void>) {
  console.log(`\n· Apagando ${servicio}…`);
  compose("stop", servicio);
  await esperar(servicio, "caido");
  try {
    await prueba();
  } finally {
    compose("start", servicio);
    await esperar(servicio, "arriba");
    console.log(`· ${servicio} volvió`);
  }
}

function ok(cond: boolean, mensaje: string) {
  assert.ok(cond, mensaje);
  console.log(`  ✓ ${mensaje}`);
}

async function main() {
  const inicial = await salud();
  const caidos = Object.entries(inicial).filter(([, e]) => e !== "arriba");
  assert.ok(Object.keys(inicial).length > 0, "/api/salud no lista servicios: ¿corre pnpm servicios?");
  assert.equal(caidos.length, 0, `Servicios caídos antes de empezar: ${caidos.map(([s]) => s).join(", ")}`);

  const supervisor = await ingresar({ usuario: "supervisor1", clave: CLAVE_PERSONAL_DEMO }, "supervisor1");
  const eventosAntes = (await llamar("GET", "/api/auditoria/verificar", supervisor)).json?.total as number;

  await conServicioCaido("pagos", async () => {
    const calendario = await llamar("GET", "/api/pagos/calendario?placa=PDA-1005");
    ok(calendario.status === 503 && codigo(calendario) === "SERVICIO_NO_DISPONIBLE", "pagos responde 503 desde el gateway");
    const conciliacion = await llamar("GET", "/api/auditoria/conciliacion", supervisor);
    ok(conciliacion.status === 503 && codigo(conciliacion) === "SERVICIO_NO_DISPONIBLE", "la conciliación, que consulta pagos, da 503 sin colgarse");
    ok((await llamar("GET", "/api/rtv/dia", supervisor)).status === 200, "RTV sigue atendiendo");
    ok((await llamar("GET", "/api/turnos/tablero")).status === 200, "el tablero de turnos sigue atendiendo");
    ok((await llamar("GET", "/api/auditoria/verificar", supervisor)).status === 200, "la bitácora sigue atendiendo");
  });

  await conServicioCaido("identidad", async () => {
    const otp = await llamar("POST", "/api/auth/otp", undefined, { cedula: "1700000019" });
    ok(otp.status === 503, "no se puede ingresar mientras identidad está caída");
    const yo = await llamar("GET", "/api/auth/me", supervisor);
    ok(yo.status === 200 && yo.json?.degradada === true, "/api/auth/me devuelve la sesión de respaldo (degradada)");
    ok((await llamar("GET", "/api/rtv/dia", supervisor)).status === 200, "RTV acepta la sesión validada con el JWT");
    ok((await llamar("GET", "/api/auditoria/verificar", supervisor)).status === 200, "auditoría acepta la sesión validada con el JWT");
    ok((await llamar("GET", "/api/rtv/dia")).status === 401, "sin cookie sigue siendo 401");
  });

  await conServicioCaido("auditoria", async () => {
    const cookie = await ingresar({ usuario: "rtv1", clave: CLAVE_PERSONAL_DEMO }, "rtv1");
    ok(cookie.startsWith("ant_session="), "se puede ingresar con auditoría caída (antifraude falla abierto)");
    ok((await llamar("GET", "/api/auditoria/verificar", supervisor)).status === 503, "la bitácora responde 503 mientras está caída");
  });

  // Los eventos del ingreso de rtv1 esperaban en la cola de identidad: llegan al volver.
  // Hasta 30 s: el cortacircuitos de identidad puede seguir abierto 10 s y la cola reintenta cada 5 s.
  const verificacion = await reintentar(
    () => llamar("GET", "/api/auditoria/verificar", supervisor),
    (r) => (r.json?.total as number) >= eventosAntes + 2,
    30,
  );
  ok((verificacion.json?.total as number) >= eventosAntes + 2, "los eventos encolados llegaron a la bitácora");
  ok(verificacion.json?.integra === true, "la cadena de la bitácora sigue íntegra");

  console.log("\nOK: cada caída quedó contenida en su servicio.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
