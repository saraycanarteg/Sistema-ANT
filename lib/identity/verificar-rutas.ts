import assert from "node:assert/strict";
import { CLAVE_PERSONAL_DEMO, OTP_DEMO } from "@/lib/contracts/seed";

// Verifica que ninguna ruta de personal quede abierta:
// - sin sesión: 401 en APIs protegidas y 307 a /staff/ingresar en páginas /staff/*
// - rol equivocado: 403 en rutas de personal
// - excepciones: doble aprobación de supervisores distintos y rechazo de autoaprobación (409)
// Uso: BASE_URL=http://localhost:3000 pnpm exec tsx lib/identity/verificar-rutas.ts

const BASE_URL = process.env.BASE_URL ?? "http://localhost:3000";

function extraerCookie(res: Response): string {
  const setCookie = res.headers.get("set-cookie");
  assert.ok(setCookie, "Se esperaba cookie de sesión en /api/auth/verify");
  return setCookie.split(";")[0];
}

async function loginCiudadano(cedula: string): Promise<string> {
  const r1 = await fetch(`${BASE_URL}/api/auth/otp`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ cedula }),
  });
  assert.equal(r1.status, 200, `OTP ciudadano falló (${r1.status})`);
  const otpBody = (await r1.json()) as { destino?: string; expiraEn?: string };
  assert.ok(otpBody.destino && otpBody.expiraEn, "OTP ciudadano debe devolver { destino, expiraEn }");

  const r2 = await fetch(`${BASE_URL}/api/auth/verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identificador: cedula, codigo: OTP_DEMO }),
  });
  assert.equal(r2.status, 200, `Verify ciudadano falló (${r2.status})`);
  return extraerCookie(r2);
}

async function loginPersonal(usuario: string): Promise<string> {
  const r1 = await fetch(`${BASE_URL}/api/auth/otp`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ usuario, clave: CLAVE_PERSONAL_DEMO }),
  });
  assert.equal(r1.status, 200, `OTP personal (${usuario}) falló (${r1.status})`);
  const otpBody = (await r1.json()) as { destino?: string; expiraEn?: string };
  assert.ok(otpBody.destino && otpBody.expiraEn, "OTP personal debe devolver { destino, expiraEn }");

  const r2 = await fetch(`${BASE_URL}/api/auth/verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identificador: usuario, codigo: OTP_DEMO }),
  });
  assert.equal(r2.status, 200, `Verify personal (${usuario}) falló (${r2.status})`);
  return extraerCookie(r2);
}

async function llamar(
  method: string,
  path: string,
  cookie?: string,
  body?: unknown,
): Promise<{ status: number; json: unknown; location: string | null }> {
  const headers: Record<string, string> = {};
  if (cookie) headers.Cookie = cookie;
  if (body !== undefined) headers["Content-Type"] = "application/json";

  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    redirect: "manual",
  });
  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  return { status: res.status, json, location: res.headers.get("location") };
}

async function main() {
  // 1. Rutas públicas sin sesión
  const salud = await llamar("GET", "/api/salud");
  assert.equal(salud.status, 200, "GET /api/salud debe ser pública");
  const staffLogin = await llamar("GET", "/staff/ingresar");
  assert.equal(staffLogin.status, 200, "GET /staff/ingresar debe ser pública");

  // 2. Sesiones de prueba
  const [cCiudadano, cRtv, cVentanilla, cSup1, cSup2, cAuditor] = await Promise.all([
    loginCiudadano("1700000019"),
    loginPersonal("rtv1"),
    loginPersonal("ventanilla1"),
    loginPersonal("supervisor1"),
    loginPersonal("supervisor2"),
    loginPersonal("auditor1"),
  ]);

  // 3. Páginas /staff/* bloqueadas sin sesión y para ciudadanos
  const paginasPersonal = [
    "/staff",
    "/staff/rtv",
    "/staff/excepciones",
    "/staff/ventanilla",
    "/staff/turnos",
    "/staff/pagos",
    "/staff/integracion",
    "/staff/historico",
    "/staff/auditoria",
    "/staff/privacidad",
  ];
  for (const ruta of paginasPersonal) {
    const sinSesion = await llamar("GET", ruta);
    assert.equal(sinSesion.status, 307, `${ruta} sin sesión debe redirigir (307)`);
    assert.ok(sinSesion.location?.includes("/staff/ingresar"), `${ruta} debe redirigir a /staff/ingresar`);

    const comoCiudadano = await llamar("GET", ruta, cCiudadano);
    assert.equal(comoCiudadano.status, 307, `${ruta} para ciudadano debe redirigir (307)`);
  }

  // 4. Todas las APIs de personal/protegidas devuelven 401 sin sesión
  const apisProtegidas: [string, string][] = [
    ["GET", "/api/auth/me"],
    ["POST", "/api/rtv/checkin"],
    ["POST", "/api/rtv/t1/resultado"],
    ["POST", "/api/rtv/t1/re-revision"],
    ["GET", "/api/rtv/dia"],
    ["GET", "/api/excepciones"],
    ["POST", "/api/excepciones"],
    ["POST", "/api/excepciones/e1/aprobar"],
    ["POST", "/api/registro/cierre"],
    ["GET", "/api/registro/historico/PDA-1005"],
    ["POST", "/api/integracion/legado"],
    ["POST", "/api/integracion/procesar"],
    ["GET", "/api/integracion/outbox"],
    ["GET", "/api/pagos/dia"],
    ["POST", "/api/pagos/fuentes"],
    ["GET", "/api/turnos/del-dia"],
    ["POST", "/api/turnos/capacidad"],
    ["GET", "/api/auditoria/eventos"],
    ["GET", "/api/auditoria/verificar"],
    ["GET", "/api/auditoria/exportar"],
    ["GET", "/api/auditoria/alertas"],
    ["GET", "/api/auditoria/conciliacion"],
    ["POST", "/api/auditoria/demo/alterar"],
    ["GET", "/api/privacidad/solicitudes"],
  ];
  for (const [method, path] of apisProtegidas) {
    const res = await llamar(method, path);
    assert.equal(res.status, 401, `${method} ${path} sin sesión debe devolver 401 (dio ${res.status})`);
  }

  // 5. Rol equivocado -> 403 en las rutas de personal de Carlos
  const casos403: [string, string, string, unknown?][] = [
    ["GET", "/api/rtv/dia", cCiudadano],
    ["GET", "/api/rtv/dia", cVentanilla],
    ["POST", "/api/rtv/checkin", cCiudadano, { token: "x", placa: "PDA-1005" }],
    ["POST", "/api/rtv/checkin", cVentanilla, { token: "x", placa: "PDA-1005" }],
    ["POST", "/api/rtv/checkin", cSup1, { token: "x", placa: "PDA-1005" }],
    ["POST", "/api/rtv/checkin", cAuditor, { token: "x", placa: "PDA-1005" }],
    ["POST", "/api/rtv/t1/resultado", cCiudadano],
    ["POST", "/api/rtv/t1/resultado", cVentanilla],
    ["POST", "/api/rtv/t1/resultado", cAuditor],
    ["POST", "/api/rtv/t1/re-revision", cCiudadano],
    ["POST", "/api/rtv/t1/re-revision", cVentanilla],
    ["GET", "/api/excepciones", cCiudadano],
    ["GET", "/api/excepciones", cRtv],
    ["POST", "/api/excepciones", cCiudadano, { tipo: "reapertura_cupos", motivo: "Motivo de prueba valido" }],
    ["POST", "/api/excepciones", cRtv, { tipo: "reapertura_cupos", motivo: "Motivo de prueba valido" }],
    ["POST", "/api/excepciones", cAuditor, { tipo: "reapertura_cupos", motivo: "Motivo de prueba valido" }],
    ["POST", "/api/excepciones/e1/aprobar", cCiudadano],
    ["POST", "/api/excepciones/e1/aprobar", cRtv],
    ["POST", "/api/excepciones/e1/aprobar", cVentanilla],
    ["POST", "/api/excepciones/e1/aprobar", cAuditor],
  ];
  for (const [method, path, cookie, body] of casos403) {
    const res = await llamar(method, path, cookie, body);
    assert.equal(res.status, 403, `${method} ${path} con rol equivocado debe devolver 403 (dio ${res.status})`);
  }

  // 6. Roles autorizados acceden a sus paneles y los demás redirigen a su inicio
  assert.equal((await llamar("GET", "/staff/rtv", cRtv)).status, 200);
  assert.equal((await llamar("GET", "/staff/excepciones", cSup1)).status, 200);
  const rtvEnExc = await llamar("GET", "/staff/excepciones", cRtv);
  assert.equal(rtvEnExc.status, 307, "rtv1 en /staff/excepciones debe redirigir a /staff/rtv");
  assert.ok(rtvEnExc.location?.endsWith("/staff/rtv"));
  const rtvEnAud = await llamar("GET", "/staff/auditoria", cRtv);
  assert.equal(rtvEnAud.status, 307, "rtv1 en /staff/auditoria debe redirigir a /staff/rtv");
  const supEnPriv = await llamar("GET", "/staff/privacidad", cSup1);
  assert.equal(supEnPriv.status, 307, "supervisor1 en /staff/privacidad debe redirigir a /staff");
  assert.equal((await llamar("GET", "/api/rtv/dia", cRtv)).status, 200);
  assert.equal((await llamar("GET", "/api/rtv/dia", cSup1)).status, 200);
  assert.equal((await llamar("GET", "/api/rtv/dia", cAuditor)).status, 200);
  assert.equal((await llamar("GET", "/api/excepciones", cAuditor)).status, 200);

  // 7. Flujo E10: autoaprobación rechazada y doble aprobación con 2 supervisores distintos
  const creadaPorSup1 = await llamar("POST", "/api/excepciones", cSup1, {
    tipo: "anulacion_matricula",
    tramiteId: "tramite-e10-auto",
    motivo: "Prueba de bloqueo de autoaprobacion por supervisor",
  });
  assert.equal(creadaPorSup1.status, 201);
  const excAutoId = (creadaPorSup1.json as { id: string }).id;

  const intentoAuto = await llamar("POST", `/api/excepciones/${excAutoId}/aprobar`, cSup1);
  assert.equal(intentoAuto.status, 409, "Autoaprobación debe dar 409");
  assert.equal(
    (intentoAuto.json as { error: { codigo: string } }).error.codigo,
    "AUTOAPROBACION_PROHIBIDA",
  );

  const creadaPorVent = await llamar("POST", "/api/excepciones", cVentanilla, {
    tipo: "anulacion_matricula",
    tramiteId: "tramite-e10-doble",
    motivo: "Error material verificado en emision de matricula",
  });
  assert.equal(creadaPorVent.status, 201);
  const excDobleId = (creadaPorVent.json as { id: string }).id;

  const aprob1 = await llamar("POST", `/api/excepciones/${excDobleId}/aprobar`, cSup1);
  assert.equal(aprob1.status, 200);
  assert.equal((aprob1.json as { estado: string }).estado, "pendiente");
  assert.equal((aprob1.json as { aprobadores: string[] }).aprobadores.length, 1);

  const repetidaSup1 = await llamar("POST", `/api/excepciones/${excDobleId}/aprobar`, cSup1);
  assert.equal(repetidaSup1.status, 409);
  assert.equal(
    (repetidaSup1.json as { error: { codigo: string } }).error.codigo,
    "AUTOAPROBACION_PROHIBIDA",
  );

  const aprob2 = await llamar("POST", `/api/excepciones/${excDobleId}/aprobar`, cSup2);
  assert.equal(aprob2.status, 200);
  assert.equal((aprob2.json as { estado: string }).estado, "aprobada");
  assert.equal((aprob2.json as { aprobadores: string[] }).aprobadores.length, 2);

  console.log(
    `OK: ${paginasPersonal.length} páginas /staff, ${apisProtegidas.length} APIs sin sesión (401), ${casos403.length} pruebas RBAC (403) y flujo E10 verificados.`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
