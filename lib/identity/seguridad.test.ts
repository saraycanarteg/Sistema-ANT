import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { join, relative, sep } from "node:path";
import test from "node:test";
import { decodeJwt } from "jose";
import { ErrorDominio, type Rol } from "@/lib/contracts";
import { CLAVE_PERSONAL_DEMO, OTP_DEMO } from "@/lib/contracts/seed";
import { esHorarioLaboralRtv } from "@/lib/rtv/service";
import { esRutaApiPublica, RUTAS_API_CON_CAMBIO_CLAVE, rolesRequeridosParaApi } from "./acceso";
import { obtenerCanalOtp } from "./canal-otp";
import { incumplimientosClave } from "./clave";
import {
  firmarSesionToken,
  getSessionSecretKey,
  SESION_DURACION_MAXIMA_SECONDS,
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  verificarSesionToken,
} from "./jwt";
import { sesionPorToken } from "./respaldo";
import { calcularRenovacion, exigirClaveVigente } from "./service";

test("P0.3: SESSION_SECRET ausente o menor a 32 bytes lanza error al primer uso", () => {
  const original = process.env.SESSION_SECRET;
  try {
    delete process.env.SESSION_SECRET;
    assert.throws(() => getSessionSecretKey(), /32 bytes/);

    process.env.SESSION_SECRET = "demasiado-corto";
    assert.throws(() => getSessionSecretKey(), /32 bytes/);

    process.env.SESSION_SECRET = "clave-valida-de-mas-de-treinta-y-dos-bytes-000";
    const key = getSessionSecretKey();
    assert.ok(key.byteLength >= 32);
  } finally {
    if (original === undefined) {
      delete process.env.SESSION_SECRET;
    } else {
      process.env.SESSION_SECRET = original;
    }
  }
});

test("P1.5: horario laboral RTV en America/Guayaquil (07:00 a 17:59)", () => {
  assert.equal(esHorarioLaboralRtv(new Date("2026-06-15T11:59:00Z")), false); // 06:59 EC
  assert.equal(esHorarioLaboralRtv(new Date("2026-06-15T12:00:00Z")), true); // 07:00 EC
  assert.equal(esHorarioLaboralRtv(new Date("2026-06-15T17:30:00Z")), true); // 12:30 EC
  assert.equal(esHorarioLaboralRtv(new Date("2026-06-15T22:59:00Z")), true); // 17:59 EC
  assert.equal(esHorarioLaboralRtv(new Date("2026-06-15T23:00:00Z")), false); // 18:00 EC
  assert.equal(esHorarioLaboralRtv(new Date("2026-06-16T03:00:00Z")), false); // 22:00 EC
});

// --- P0.3: canal real de OTP y cambio de clave obligatorio ---

const VARIABLES_CANAL = ["DEMO_FECHA", "OTP_CANAL", "OTP_WEBHOOK_URL", "OTP_WEBHOOK_TOKEN", "ANT_ENTORNO"];
const TOKEN_WEBHOOK = randomBytes(32).toString("hex");

async function conEntorno<T>(valores: Record<string, string | undefined>, fn: () => Promise<T> | T): Promise<T> {
  const originales = Object.fromEntries(VARIABLES_CANAL.map((v) => [v, process.env[v]]));
  const errorOriginal = console.error;
  console.error = () => undefined; // canalNoDisponible registra la causa; aquí no hace falta verla
  try {
    for (const v of VARIABLES_CANAL) delete process.env[v];
    for (const [k, v] of Object.entries(valores)) if (v !== undefined) process.env[k] = v;
    return await fn();
  } finally {
    console.error = errorOriginal;
    for (const [k, v] of Object.entries(originales)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
}

const esCodigo = (codigo: string) => (e: unknown) => e instanceof ErrorDominio && e.codigo === codigo;

test("P0.3: política de clave rechaza la clave sembrada, las cortas y las que contienen datos personales", () => {
  assert.ok(incumplimientosClave(CLAVE_PERSONAL_DEMO).length > 0);
  assert.ok(incumplimientosClave("corta1A!").length > 0);
  assert.ok(incumplimientosClave("solominusculaslargas").length > 0);
  assert.ok(incumplimientosClave("Aaaa-1111-Bbbb").some((f) => f.includes("4 veces")));
  assert.ok(incumplimientosClave("Password2026").some((f) => f.includes("común")));
  assert.ok(
    incumplimientosClave("Rtv1-Segura-2026!", { usuario: "rtv1" }).some((f) => f.includes("usuario")),
  );
  assert.ok(
    incumplimientosClave("Supervisora-Quito#77", { nombre: "Supervisora 1" }).some((f) => f.includes("nombre")),
  );
  assert.deepEqual(incumplimientosClave("Revision-Tecnica#2026", { usuario: "rtv1", nombre: "Operador RTV 1" }), []);
});

test("P0.3: sin canal de OTP configurado se falla cerrado (503) fuera de demo", async () => {
  await conEntorno({}, () => assert.throws(() => obtenerCanalOtp(), esCodigo("SERVICIO_NO_DISPONIBLE")));
  await conEntorno({ OTP_CANAL: "demo" }, () =>
    assert.throws(() => obtenerCanalOtp(), esCodigo("SERVICIO_NO_DISPONIBLE")),
  );
  await conEntorno({ OTP_CANAL: "sms-magico" }, () =>
    assert.throws(() => obtenerCanalOtp(), esCodigo("SERVICIO_NO_DISPONIBLE")),
  );
  await conEntorno({ DEMO_FECHA: "2026-06-15" }, () => {
    const canal = obtenerCanalOtp();
    assert.equal(canal.nombre, "demo");
    assert.equal(canal.generarCodigo(), OTP_DEMO);
  });
});

test("P0.3: el webhook exige token ≥ 32 bytes y https en producción", async () => {
  await conEntorno(
    { OTP_CANAL: "webhook", OTP_WEBHOOK_URL: "https://pasarela.example/otp", OTP_WEBHOOK_TOKEN: "corto" },
    () => assert.throws(() => obtenerCanalOtp(), esCodigo("SERVICIO_NO_DISPONIBLE")),
  );
  await conEntorno(
    {
      OTP_CANAL: "webhook",
      OTP_WEBHOOK_URL: "http://pasarela.example/otp",
      OTP_WEBHOOK_TOKEN: TOKEN_WEBHOOK,
      ANT_ENTORNO: "produccion",
    },
    () => assert.throws(() => obtenerCanalOtp(), esCodigo("SERVICIO_NO_DISPONIBLE")),
  );
  await conEntorno(
    { OTP_CANAL: "webhook", OTP_WEBHOOK_URL: "https://pasarela.example/otp", OTP_WEBHOOK_TOKEN: TOKEN_WEBHOOK },
    () => {
      const canal = obtenerCanalOtp();
      assert.equal(canal.nombre, "webhook");
      const codigo = canal.generarCodigo();
      assert.match(codigo, /^\d{6}$/);
    },
  );
});

test("P0.3: el webhook envía el código con Bearer y sin cédula, y falla cerrado si la pasarela falla", async () => {
  const recibidos: { auth?: string; idem?: string; cuerpo: Record<string, string> }[] = [];
  let estado = 202;
  const servidor = createServer((req, res) => {
    let datos = "";
    req.on("data", (c) => (datos += c));
    req.on("end", () => {
      recibidos.push({
        auth: req.headers.authorization,
        idem: req.headers["idempotency-key"] as string | undefined,
        cuerpo: JSON.parse(datos),
      });
      res.writeHead(estado).end();
    });
  });
  await new Promise<void>((ok) => servidor.listen(0, "127.0.0.1", ok));
  const { port } = servidor.address() as AddressInfo;

  try {
    await conEntorno(
      { OTP_CANAL: "webhook", OTP_WEBHOOK_URL: `http://127.0.0.1:${port}/otp`, OTP_WEBHOOK_TOKEN: TOKEN_WEBHOOK },
      async () => {
        const canal = obtenerCanalOtp();
        const envio = {
          referencia: "desafio-1",
          codigo: "482913",
          expiraEn: new Date(Date.now() + 5 * 60_000),
          contacto: { correo: "ana.demo@correo.example", telefono: null },
        };
        const destino = await canal.enviar(envio);
        assert.equal(destino, "a•••@correo.example");
        const [r] = recibidos;
        assert.equal(r.auth, `Bearer ${TOKEN_WEBHOOK}`);
        assert.equal(r.idem, "desafio-1");
        assert.equal(r.cuerpo.medio, "correo");
        assert.equal(r.cuerpo.destino, "ana.demo@correo.example");
        assert.ok(r.cuerpo.mensaje.includes("482913"));
        assert.ok(!JSON.stringify(r.cuerpo).includes("cedula"));

        assert.equal(
          await canal.enviar({ ...envio, contacto: { correo: null, telefono: "+593 99 000 0123" } }),
          "••• 123",
        );
        assert.equal(recibidos[1].cuerpo.medio, "sms");

        await assert.rejects(
          canal.enviar({ ...envio, contacto: { correo: null, telefono: null } }),
          esCodigo("VALIDACION_INVALIDA"),
        );

        estado = 500;
        await assert.rejects(canal.enviar(envio), esCodigo("SERVICIO_NO_DISPONIBLE"));
      },
    );
  } finally {
    await new Promise((ok) => servidor.close(ok));
  }
});

test("P0.3: con cambio de clave pendiente la sesión solo sirve para consultarse, también en modo degradado", async () => {
  const original = process.env.SESSION_SECRET;
  process.env.SESSION_SECRET = randomBytes(32).toString("hex");
  try {
    const base = { jti: "s-1", sub: "p-rtv1", roles: ["rtv"] as Rol[], mfa: true };
    const conCambio = await firmarSesionToken({ ...base, cambioClave: true });
    const sinCambio = await firmarSesionToken(base);
    assert.equal((await verificarSesionToken(conCambio))?.cambioClave, true);
    assert.equal((await verificarSesionToken(sinCambio))?.cambioClave, false);

    assert.throws(() => exigirClaveVigente(true, ["rtv"]), esCodigo("ACCESO_DENEGADO"));
    assert.doesNotThrow(() => exigirClaveVigente(true));
    assert.doesNotThrow(() => exigirClaveVigente(false, ["rtv"]));

    const peticion = (token: string) =>
      new Request("http://localhost/api/rtv/dia", { headers: { cookie: `${SESSION_COOKIE_NAME}=${token}` } });
    await assert.rejects(sesionPorToken(peticion(conCambio), ["rtv"]), esCodigo("ACCESO_DENEGADO"));
    const degradada = await sesionPorToken(peticion(sinCambio), ["rtv"]);
    assert.equal(degradada.degradada, true);
  } finally {
    if (original === undefined) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = original;
  }
});

// --- P2.1: renovación de la sesión con tope absoluto ---

test("P2.1: la sesión se renueva solo en la segunda mitad del token y nunca pasa el tope de la jornada", () => {
  const ahora = new Date("2026-06-15T15:00:00Z");
  const min = (n: number) => n * 60_000;
  const ttl = SESSION_TTL_SECONDS * 1000;
  const tope = SESION_DURACION_MAXIMA_SECONDS * 1000;
  const sesion = (creadaHaceMs: number, restanteMs: number) => ({
    creadaEn: new Date(ahora.getTime() - creadaHaceMs),
    expiraEn: new Date(ahora.getTime() + restanteMs),
  });

  // Ventana corta de token (P2.1): como máximo 10 minutos en modo degradado.
  assert.ok(SESSION_TTL_SECONDS <= 10 * 60);

  // Recién abierta: todavía no toca (sin escrituras ni eventos si el cliente insiste).
  assert.equal(calcularRenovacion(sesion(0, ttl), ahora), null);
  assert.equal(calcularRenovacion(sesion(min(1), ttl / 2 + 1000), ahora), null);

  // Segunda mitad: vuelve a durar un TTL completo desde ahora.
  assert.deepEqual(calcularRenovacion(sesion(ttl * 0.75, ttl * 0.25), ahora), new Date(ahora.getTime() + ttl));

  // Cerca del tope: se recorta a creadaEn + duración máxima.
  const casiTope = sesion(tope - ttl * 0.6, ttl * 0.3);
  assert.deepEqual(calcularRenovacion(casiTope, ahora), new Date(casiTope.creadaEn.getTime() + tope));

  // En el tope o vencida: no se renueva; hay que ingresar otra vez.
  assert.equal(calcularRenovacion(sesion(tope - ttl * 0.2, ttl * 0.2), ahora), null);
  assert.equal(calcularRenovacion(sesion(tope + min(1), -min(1)), ahora), null);
});

test("P2.1: el token vence en la misma fecha que la sesión en la base", async () => {
  const original = process.env.SESSION_SECRET;
  process.env.SESSION_SECRET = randomBytes(32).toString("hex");
  try {
    const expiraEn = new Date(Date.now() + 7 * 60_000);
    const token = await firmarSesionToken({ jti: "s-1", sub: "p-rtv1", roles: ["rtv"], mfa: true }, expiraEn);
    assert.equal(decodeJwt(token).exp, Math.floor(expiraEn.getTime() / 1000));

    const vencido = await firmarSesionToken(
      { jti: "s-1", sub: "p-rtv1", roles: ["rtv"], mfa: true },
      new Date(Date.now() - 1000),
    );
    assert.equal(await verificarSesionToken(vencido), null);
  } finally {
    if (original === undefined) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = original;
  }
});

// --- Defensa en profundidad: matriz de /api/* en el proxy ---

function rutasApi(): { ruta: string; metodos: string[] }[] {
  const raiz = join(process.cwd(), "app", "api");
  const encontradas: { ruta: string; metodos: string[] }[] = [];
  const recorrer = (dir: string) => {
    for (const entrada of readdirSync(dir, { withFileTypes: true })) {
      const camino = join(dir, entrada.name);
      if (entrada.isDirectory()) recorrer(camino);
      else if (entrada.name === "route.ts") {
        const segmentos = relative(raiz, dir).split(sep).filter(Boolean);
        // Un valor de ejemplo por segmento dinámico ([id], [placa], [turnoId]).
        const ruta = `/api/${segmentos.map((s) => (s.startsWith("[") ? "x1" : s)).join("/")}`;
        const metodos = [
          ...readFileSync(camino, "utf8").matchAll(/export (?:const|async function) (GET|POST|PUT|PATCH|DELETE)\b/g),
        ].map((m) => m[1]);
        encontradas.push({ ruta, metodos });
      }
    }
  };
  recorrer(raiz);
  return encontradas;
}

test("Defensa en profundidad: toda ruta de app/api es pública o tiene regla de roles en el proxy", () => {
  const rutas = rutasApi();
  assert.ok(rutas.length > 40, `se esperaban más de 40 rutas en app/api (hay ${rutas.length})`);

  const sinRegla = rutas.flatMap(({ ruta, metodos }) =>
    metodos.filter((m) => !esRutaApiPublica(ruta, m) && !rolesRequeridosParaApi(ruta, m)).map((m) => `${m} ${ruta}`),
  );
  assert.deepEqual(
    sinRegla,
    [],
    "Estas rutas no tienen regla en el proxy. Agrégalas a REGLAS_API (o a las públicas) en lib/identity/acceso.ts",
  );

  // Las tres rutas que antes solo protegía su handler.
  for (const ruta of ["/api/tramites/x1", "/api/turnos/x1", "/api/pagos/prevalidar"]) {
    assert.deepEqual(rolesRequeridosParaApi(ruta, "GET"), ["ciudadano", "rtv", "ventanilla", "supervisor", "auditor"]);
  }
  // Las rutas fijas de turnos y trámites conservan su regla propia.
  assert.deepEqual(rolesRequeridosParaApi("/api/turnos/del-dia", "GET"), ["rtv", "ventanilla", "supervisor", "auditor"]);
  assert.deepEqual(rolesRequeridosParaApi("/api/tramites/mis", "GET"), ["ciudadano"]);

  // Con cambio de clave pendiente la sesión se puede renovar (conserva la marca "cc").
  assert.ok(RUTAS_API_CON_CAMBIO_CLAVE.has("/api/auth/renovar"));
});
