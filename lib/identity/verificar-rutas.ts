import assert from "node:assert/strict";
import { randomInt } from "node:crypto";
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

async function iniciarSesion(
  cuerpoOtp: { cedula: string } | { usuario: string; clave: string },
  identificador: string,
  ipPrueba: string,
): Promise<string> {
  const headers = {
    "Content-Type": "application/json",
    "x-forwarded-for": ipPrueba,
  };
  const r1 = await fetch(`${BASE_URL}/api/auth/otp`, {
    method: "POST",
    headers,
    body: JSON.stringify(cuerpoOtp),
  });
  assert.equal(r1.status, 200, `OTP (${identificador}) falló (${r1.status})`);
  const otpBody = (await r1.json()) as { destino?: string; expiraEn?: string };
  assert.ok(otpBody.destino && otpBody.expiraEn, "OTP debe devolver { destino, expiraEn }");

  const r2 = await fetch(`${BASE_URL}/api/auth/verify`, {
    method: "POST",
    headers,
    body: JSON.stringify({ identificador, codigo: OTP_DEMO }),
  });
  assert.equal(r2.status, 200, `Verify (${identificador}) falló (${r2.status})`);
  return extraerCookie(r2);
}

const loginCiudadano = (cedula: string, ip: string) => iniciarSesion({ cedula }, cedula, ip);
const loginPersonal = (usuario: string, ip: string) =>
  iniciarSesion({ usuario, clave: CLAVE_PERSONAL_DEMO }, usuario, ip);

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

  // 2. Sesiones de prueba (IP de prueba por usuario para no chocar con el límite 5/min por IP)
  const [cCiudadano, cRtv, cVentanilla, cSup1, cSup2, cAuditor] = await Promise.all([
    loginCiudadano("1700000019", "198.51.100.10"),
    loginPersonal("rtv1", "198.51.100.11"),
    loginPersonal("ventanilla1", "198.51.100.12"),
    loginPersonal("supervisor1", "198.51.100.13"),
    loginPersonal("supervisor2", "198.51.100.14"),
    loginPersonal("auditor1", "198.51.100.15"),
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
    "/staff/cuentas",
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
    ["POST", "/api/auth/renovar"],
    ["POST", "/api/auth/clave"],
    ["GET", "/api/tramites/x1"],
    ["GET", "/api/turnos/x1"],
    ["GET", "/api/pagos/prevalidar?tramiteId=x1"],
    ["GET", "/api/auth/usuarios"],
    ["POST", "/api/auth/usuarios/p-rtv1/revocar"],
    ["POST", "/api/rtv/checkin"],
    ["POST", "/api/rtv/t1/resultado"],
    ["POST", "/api/rtv/t1/re-revision"],
    ["GET", "/api/rtv/dia"],
    ["GET", "/api/excepciones"],
    ["POST", "/api/excepciones"],
    ["POST", "/api/excepciones/e1/aprobar"],
    ["POST", "/api/excepciones/e1/revisar"],
    ["POST", "/api/registro/cierre"],
    ["POST", "/api/registro/anulacion"],
    ["GET", "/api/registro/historico/PDA-1005"],
    ["GET", "/api/registro/documento/m1"],
    ["GET", "/api/registro/matriculas/PDA-1005"],
    ["POST", "/api/integracion/legado"],
    ["POST", "/api/integracion/procesar"],
    ["GET", "/api/integracion/outbox"],
    ["GET", "/api/pagos/dia"],
    ["POST", "/api/pagos/fuentes"],
    ["GET", "/api/turnos/del-dia"],
    ["PATCH", "/api/turnos/capacidad"],
    ["GET", "/api/auditoria/eventos"],
    ["GET", "/api/auditoria/verificar"],
    ["GET", "/api/auditoria/exportar"],
    ["GET", "/api/auditoria/alertas"],
    ["POST", "/api/auditoria/alertas/a1/revisar"],
    ["GET", "/api/auditoria/conciliacion"],
    ["POST", "/api/auditoria/demo/alterar"],
    ["GET", "/api/privacidad/solicitudes"],
    ["POST", "/api/privacidad/solicitudes/s1/resolver"],
  ];
  for (const [method, path] of apisProtegidas) {
    const res = await llamar(method, path);
    assert.equal(res.status, 401, `${method} ${path} sin sesión debe devolver 401 (dio ${res.status})`);
  }

  // Ruta interna entre servicios rechaza acceso directo en monolito o sin token
  const interno = await llamar("POST", "/interno/identity/requireSession", undefined, { args: [] });
  assert.equal(interno.status, 404, `POST /interno/* sin token debe devolver 404 (dio ${interno.status})`);

  // 5. Rol equivocado -> 403 en las rutas de personal de todos los módulos
  const casos403: [string, string, string, unknown?][] = [
    ["GET", "/api/auth/usuarios", cCiudadano],
    ["GET", "/api/auth/usuarios", cRtv],
    ["GET", "/api/auth/usuarios", cAuditor],
    ["POST", "/api/auth/usuarios/p-rtv1/revocar", cCiudadano],
    ["POST", "/api/auth/usuarios/p-rtv1/revocar", cRtv],
    ["POST", "/api/auth/usuarios/p-rtv1/revocar", cAuditor],
    ["POST", "/api/auth/clave", cCiudadano, { claveActual: "x", claveNueva: "y" }],
    ["POST", "/api/excepciones/e1/revisar", cCiudadano, { observacion: "Intento no autorizado" }],
    ["POST", "/api/excepciones/e1/revisar", cSup1, { observacion: "Intento de supervisor" }],
    ["POST", "/api/excepciones/e1/revisar", cVentanilla, { observacion: "Intento de ventanilla" }],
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
    ["POST", "/api/registro/cierre", cCiudadano],
    ["POST", "/api/registro/cierre", cRtv],
    ["POST", "/api/registro/cierre", cAuditor],
    ["POST", "/api/registro/anulacion", cVentanilla],
    ["POST", "/api/registro/anulacion", cAuditor],
    ["GET", "/api/registro/historico/PDA-1005", cCiudadano],
    ["GET", "/api/registro/historico/PDA-1005", cRtv],
    ["GET", "/api/registro/documento/m1", cRtv],
    ["GET", "/api/registro/matriculas/PDA-1005", cRtv],
    ["POST", "/api/integracion/legado", cCiudadano],
    ["POST", "/api/integracion/legado", cVentanilla],
    ["POST", "/api/integracion/legado", cAuditor],
    ["POST", "/api/integracion/procesar", cCiudadano],
    ["POST", "/api/integracion/procesar", cVentanilla],
    ["GET", "/api/integracion/outbox", cCiudadano],
    ["GET", "/api/integracion/outbox", cRtv],
    ["GET", "/api/pagos/dia", cCiudadano],
    ["GET", "/api/pagos/dia", cVentanilla],
    ["POST", "/api/pagos/fuentes", cCiudadano],
    ["POST", "/api/pagos/fuentes", cAuditor],
    ["GET", "/api/turnos/del-dia", cCiudadano],
    ["PATCH", "/api/turnos/capacidad", cCiudadano],
    ["PATCH", "/api/turnos/capacidad", cRtv],
    ["PATCH", "/api/turnos/capacidad", cAuditor],
    ["GET", "/api/auditoria/eventos", cCiudadano],
    ["GET", "/api/auditoria/eventos", cRtv],
    ["GET", "/api/auditoria/verificar", cCiudadano],
    ["GET", "/api/auditoria/exportar", cVentanilla],
    ["GET", "/api/auditoria/alertas", cRtv],
    ["POST", "/api/auditoria/alertas/a1/revisar", cVentanilla],
    ["GET", "/api/auditoria/conciliacion", cVentanilla],
    ["POST", "/api/auditoria/demo/alterar", cRtv],
    ["GET", "/api/privacidad/solicitudes", cCiudadano],
    ["GET", "/api/privacidad/solicitudes", cSup1],
    ["POST", "/api/privacidad/solicitudes/s1/resolver", cSup1],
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

  // 7b. P1.5: Revisión posterior obligatoria por auditor independiente (≤ 24 h)
  const revAud = await llamar("POST", `/api/excepciones/${excDobleId}/revisar`, cAuditor, {
    observacion: "Respaldo documental y doble firma verificados sin conflicto de interés.",
  });
  assert.equal(revAud.status, 200, `Revisión de auditor falló (${revAud.status})`);
  assert.ok((revAud.json as { revisadaPor?: string }).revisadaPor, "Debe registrar revisadaPor");
  const revDuplicada = await llamar("POST", `/api/excepciones/${excDobleId}/revisar`, cAuditor, {
    observacion: "Segundo intento de revisión debe rechazarse",
  });
  assert.equal(revDuplicada.status, 409, "Revisión duplicada debe devolver 409");

  // 8. P0.4: Kill-switch de sesiones y suspensión/reactivación de cuenta por supervisor
  const autoSusp = await llamar("POST", "/api/auth/usuarios/p-supervisor1/revocar", cSup1, {
    accion: "suspender",
    motivo: "Prueba de bloqueo de autosuspension",
  });
  assert.equal(autoSusp.status, 409, "Un supervisor no debe poder suspenderse a sí mismo");

  const suspRtv = await llamar("POST", "/api/auth/usuarios/p-rtv1/revocar", cSup1, {
    accion: "suspender",
    motivo: "Contencion preventiva en prueba de seguridad",
  });
  assert.equal(suspRtv.status, 200);
  assert.equal((suspRtv.json as { activo: boolean }).activo, false);
  assert.ok((suspRtv.json as { revocadas: number }).revocadas >= 1);

  const rtvRevocado = await llamar("GET", "/api/auth/me", cRtv);
  assert.equal(rtvRevocado.status, 401, "La sesión revocada de rtv1 debe fallar inmediatamente");

  const reactRtv = await llamar("POST", "/api/auth/usuarios/p-rtv1/revocar", cSup1, {
    accion: "reactivar",
    motivo: "Reactivacion tras prueba de contencion",
  });
  assert.equal(reactRtv.status, 200);
  assert.equal((reactRtv.json as { activo: boolean }).activo, true);
  assert.equal(
    (reactRtv.json as { debeCambiarClave?: boolean }).debeCambiarClave,
    true,
    "Reactivar una cuenta de personal debe exigir el cambio de clave",
  );

  // 8b. P0.3: cambio de clave del personal (la marca no bloquea en demo, pero la API sí valida)
  const forzarCiudadano = await llamar("POST", "/api/auth/usuarios/c1/revocar", cSup1, {
    accion: "forzar_cambio_clave",
  });
  assert.equal(forzarCiudadano.status, 400, "Una cuenta sin contraseña no puede tener cambio forzado");

  const cRtvNueva = await loginPersonal("rtv1", "198.51.100.21");
  const claveActualMala = await llamar("POST", "/api/auth/clave", cRtvNueva, {
    claveActual: "no-es-la-clave",
    claveNueva: "Revision-Tecnica#2026",
  });
  assert.equal(claveActualMala.status, 400, "Con la contraseña actual incorrecta debe devolver 400");

  const claveDebil = await llamar("POST", "/api/auth/clave", cRtvNueva, {
    claveActual: CLAVE_PERSONAL_DEMO,
    claveNueva: "demo12345",
  });
  assert.equal(claveDebil.status, 400, "Una contraseña que no cumple la política debe devolver 400");

  // 9. P1.3: Antifraude activo en /api/auth/otp y en fallos de /api/auth/verify (429)
  const enviarRafaga = (ruta: string, ip: string, cuerpo: Record<string, string>) =>
    Promise.all(
      Array.from({ length: 6 }, async () => {
        const res = await fetch(`${BASE_URL}${ruta}`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-forwarded-for": ip },
          body: JSON.stringify(cuerpo),
        });
        return res.status;
      }),
    );

  const estadosOtp = await enviarRafaga("/api/auth/otp", "198.51.100.99", {
    usuario: "usuario-inexistente",
    clave: "clave-invalida",
  });
  assert.ok(
    estadosOtp.includes(429),
    `Una ráfaga de 6 OTP desde la misma IP debe devolver 429 (dio ${estadosOtp.join(", ")})`,
  );

  const estadosVerify = await enviarRafaga("/api/auth/verify", "198.51.100.98", {
    identificador: "usuario-inexistente",
    codigo: "000000",
  });
  assert.ok(
    estadosVerify.includes(429),
    `Una ráfaga de 6 /api/auth/verify fallidos desde la misma IP debe devolver 429 (dio ${estadosVerify.join(", ")})`,
  );

  // 10. P2.1: renovación de sesión. Recién abierta todavía no toca: 200 con el mismo vencimiento
  //     y sin cookie nueva. Una sesión cerrada no se renueva.
  const yo = await llamar("GET", "/api/auth/me", cCiudadano);
  const renovar = await fetch(`${BASE_URL}/api/auth/renovar`, { method: "POST", headers: { Cookie: cCiudadano } });
  assert.equal(renovar.status, 200, `POST /api/auth/renovar con sesión debe devolver 200 (dio ${renovar.status})`);
  assert.equal(renovar.headers.get("set-cookie"), null, "Una sesión recién abierta no se renueva todavía");
  const renovada = (await renovar.json()) as { expiraEn?: string };
  assert.equal(renovada.expiraEn, (yo.json as { expiraEn?: string }).expiraEn, "Sin renovar, el vencimiento no cambia");
  await llamar("POST", "/api/auth/logout", cCiudadano);
  const trasSalir = await llamar("POST", "/api/auth/renovar", cCiudadano);
  assert.equal(trasSalir.status, 401, `Una sesión cerrada no se renueva (dio ${trasSalir.status})`);

  // 11. P2.1: los 401/403 del proxy quedan en la bitácora agrupados por origen: 20 rutas
  //     distintas pedidas desde una misma IP (escaneo con diccionario) dejan un solo evento,
  //     y la IP solo aparece como referencia de la bóveda, nunca en claro.
  const letras = (n: number) => [...String(n)].map((d) => "abcdefghij"[Number(d)]).join("");
  // Solo letras: un segmento con dígitos lo normaliza el agrupador a ":id".
  const token = Array.from({ length: 8 }, () => String.fromCodePoint(97 + randomInt(26))).join("");
  const ipEscaneo = `198.51.100.${randomInt(100, 200)}`;
  // /api/auth/me sin sesión (lo llama el cliente en cada página) no se registra: si lo hiciera,
  // abriría la ventana de esta IP y las rutas del escaneo ya no dejarían su evento.
  const yoAnonimo = await fetch(`${BASE_URL}/api/auth/me`, { headers: { "x-forwarded-for": ipEscaneo } });
  assert.equal(yoAnonimo.status, 401, "/api/auth/me sin sesión sigue devolviendo 401");
  const respuestasEscaneo = await Promise.all(
    Array.from({ length: 20 }, (_, i) =>
      fetch(`${BASE_URL}/api/escaneo-${token}-${letras(i)}`, { headers: { "x-forwarded-for": ipEscaneo } }),
    ),
  );
  assert.deepEqual(
    respuestasEscaneo.map((r) => r.status),
    new Array(20).fill(401),
    "Un escaneo sin sesión debe recibir 401 en todas las rutas",
  );
  type EventoBitacora = { tipo: string; datos: { ruta?: string; _boveda?: { ip?: string } } };
  // El evento se escribe sin esperar a la respuesta: se consulta hasta que aparezca (5 s como máximo).
  const eventosDelEscaneo = async (intentosRestantes: number): Promise<EventoBitacora[]> => {
    const lista = await llamar("GET", "/api/auditoria/eventos", cAuditor);
    const encontrados = (lista.json as EventoBitacora[]).filter((e) =>
      e.datos?.ruta?.startsWith(`/api/escaneo-${token}`),
    );
    if (encontrados.length > 0 || intentosRestantes <= 1) return encontrados;
    await new Promise((r) => setTimeout(r, 250));
    return eventosDelEscaneo(intentosRestantes - 1);
  };
  const delEscaneo = await eventosDelEscaneo(20);
  assert.equal(delEscaneo.length, 1, `20 rechazos de un origen deben dejar 1 evento (hay ${delEscaneo.length})`);
  assert.equal(delEscaneo[0].tipo, "acceso.denegado");
  assert.match(String(delEscaneo[0].datos._boveda?.ip), /^[0-9a-f]{64}$/, "La IP debe quedar como referencia de la bóveda");
  assert.ok(!JSON.stringify(delEscaneo[0]).includes(ipEscaneo), "La IP no debe aparecer en claro en la bitácora");

  console.log(
    `OK: ${paginasPersonal.length} páginas /staff, ${apisProtegidas.length} APIs sin sesión (401), ${casos403.length} pruebas RBAC (403), /interno (404), E10 + auditor 24 h, contención de usuario, cambio de clave, antifraude OTP/verify (429), renovación de sesión y bitácora agrupada de 401/403 verificados.`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
