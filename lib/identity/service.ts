import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, gt, isNotNull, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { antifraude } from "@/lib/antifraude";
import { audit } from "@/lib/audit";
import {
  Cedula,
  ErrorDominio,
  type OtpEnviado,
  type Rol,
  type Sesion,
  type VerificarOtp,
} from "@/lib/contracts";
import { db } from "@/lib/db";
import { modoDemo, obtenerCanalOtp } from "./canal-otp";
import { incumplimientosClave } from "./clave";
import { hashClave, hashOtp, verificarClave, verificarHashHex } from "./crypto";
import {
  extraerCookieDeRequest,
  firmarSesionToken,
  MENSAJE_CAMBIO_CLAVE,
  SESION_DURACION_MAXIMA_SECONDS,
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  verificarSesionToken,
} from "./jwt";
import { otps, sesiones, usuarios } from "./schema";

const OTP_TTL_MS = 5 * 60_000;
const OTP_MAX_INTENTOS = 3;
const MAX_INTENTOS_CLAVE = 5;
const BLOQUEO_BASE_MS = 5 * 60_000;
const BLOQUEO_MAX_MS = 60 * 60_000;
const VENTANA_AUDITORIA_403_MS = 10_000;
const ROLES_PERSONAL: ReadonlySet<Rol> = new Set(["rtv", "ventanilla", "supervisor", "auditor"]);

const ultimaAuditoria403 = new Map<string, number>();

export const SolicitarOtpSchema = z.union([
  z.object({
    cedula: Cedula,
    deviceId: z.string().min(1).max(128).optional(),
  }),
  z.object({
    usuario: z.string().trim().min(1, "Usuario requerido"),
    clave: z.string().min(1, "Contraseña requerida"),
    deviceId: z.string().min(1).max(128).optional(),
  }),
]);
export type SolicitarOtpInput = z.infer<typeof SolicitarOtpSchema>;

export const ContencionUsuarioSchema = z
  .object({
    accion: z
      .enum(["revocar_sesiones", "suspender", "reactivar", "forzar_cambio_clave"])
      .default("revocar_sesiones"),
    motivo: z.string().trim().min(5).max(300).optional(),
  })
  .default({ accion: "revocar_sesiones" });
export type ContencionUsuarioInput = z.infer<typeof ContencionUsuarioSchema>;

export const CambiarClaveSchema = z.object({
  claveActual: z.string().min(1, "Contraseña actual requerida").max(256),
  claveNueva: z.string().min(1, "Contraseña nueva requerida").max(256),
});
export type CambiarClaveInput = z.infer<typeof CambiarClaveSchema>;

function enmascararDestino(input: SolicitarOtpInput): string {
  if ("usuario" in input) return `${input.usuario} · MFA`;
  return `${input.cedula.slice(0, 2)}•••••${input.cedula.slice(-3)}`;
}

function calcularBloqueoMs(intentosFallidos: number): number {
  const exceso = Math.max(0, intentosFallidos - MAX_INTENTOS_CLAVE);
  return Math.min(BLOQUEO_BASE_MS * 2 ** exceso, BLOQUEO_MAX_MS);
}

export function tieneRolPersonal(roles: readonly string[]): boolean {
  return roles.some((r) => ROLES_PERSONAL.has(r as Rol));
}

export function esPeticionHttps(req: Request): boolean {
  const proto = req.headers.get("x-forwarded-proto");
  if (proto) return proto.split(",")[0].trim() === "https";
  return req.url.startsWith("https://");
}

/** Opciones de la cookie de sesión al ingresar, cambiar la clave o renovar (vence con el token). */
export function opcionesCookieSesion(req: Request, expiraEn?: Date) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: esPeticionHttps(req),
    path: "/",
    maxAge: expiraEn ? Math.max(0, Math.ceil((expiraEn.getTime() - Date.now()) / 1000)) : SESSION_TTL_SECONDS,
  };
}

/** El personal con clave sembrada o reactivada debe cambiarla antes de operar (fuera de demo). */
export function exigeCambioClave(userRow: Pick<typeof usuarios.$inferSelect, "debeCambiarClave" | "roles">): boolean {
  return userRow.debeCambiarClave && tieneRolPersonal(userRow.roles) && !modoDemo();
}

/** Con cambio de clave pendiente solo se puede consultar la sesión (rutas sin roles). */
export function exigirClaveVigente(cambioPendiente: boolean, rolesRequeridos?: Rol[]): void {
  if (cambioPendiente && rolesRequeridos && rolesRequeridos.length > 0) {
    throw new ErrorDominio("ACCESO_DENEGADO", MENSAJE_CAMBIO_CLAVE);
  }
}

async function validarCuentaDisponible(
  userRow: typeof usuarios.$inferSelect,
  ahora: Date,
  flujo: "ciudadano" | "personal",
): Promise<void> {
  if (!userRow.activo) {
    await audit.emit({
      tipo: "auth.cuenta_suspendida_rechazada",
      actor: userRow.id,
      datos: { flujo },
    });
    throw new ErrorDominio("ACCESO_DENEGADO", "Esta cuenta se encuentra suspendida");
  }
  if (userRow.bloqueadoHasta && ahora < userRow.bloqueadoHasta) {
    await audit.emit({
      tipo: "auth.cuenta_bloqueada_rechazada",
      actor: userRow.id,
      datos: { flujo },
    });
    throw new ErrorDominio(
      "LIMITE_TASA_EXCEDIDO",
      "Cuenta bloqueada temporalmente por múltiples intentos fallidos",
    );
  }
}

async function registrarFalloClavePersonal(
  userRow: typeof usuarios.$inferSelect | undefined,
  ahora: Date,
  flujo: "personal" | "cambio_clave" = "personal",
): Promise<void> {
  await audit.emit({
    tipo: "auth.clave_invalida",
    actor: userRow?.id ?? "anonimo",
    datos: { flujo },
  });
  if (!userRow) return;

  const nuevosIntentos = userRow.intentosClaveFallidos + 1;
  const bloqueoHasta =
    nuevosIntentos >= MAX_INTENTOS_CLAVE
      ? new Date(ahora.getTime() + calcularBloqueoMs(nuevosIntentos))
      : null;

  await db
    .update(usuarios)
    .set({
      intentosClaveFallidos: nuevosIntentos,
      bloqueadoHasta: bloqueoHasta ?? userRow.bloqueadoHasta,
    })
    .where(eq(usuarios.id, userRow.id));

  if (bloqueoHasta) {
    await audit.emit({
      tipo: "auth.cuenta_bloqueada",
      actor: userRow.id,
      datos: { intentos: nuevosIntentos, bloqueoMinutos: Math.round(calcularBloqueoMs(nuevosIntentos) / 60_000) },
    });
  }
}

async function validarCredencialesPersonal(
  userRow: typeof usuarios.$inferSelect | undefined,
  clave: string,
  ahora: Date,
): Promise<typeof usuarios.$inferSelect> {
  if (userRow) {
    await validarCuentaDisponible(userRow, ahora, "personal");
  }
  if (
    !userRow ||
    !userRow.claveHash ||
    !tieneRolPersonal(userRow.roles) ||
    !verificarClave(clave, userRow.claveHash)
  ) {
    await registrarFalloClavePersonal(userRow, ahora);
    throw new ErrorDominio("NO_AUTENTICADO", "Usuario o contraseña incorrectos");
  }
  if (userRow.intentosClaveFallidos > 0 || userRow.bloqueadoHasta !== null) {
    await db
      .update(usuarios)
      .set({ intentosClaveFallidos: 0, bloqueadoHasta: null })
      .where(eq(usuarios.id, userRow.id));
  }
  return userRow;
}

export async function solicitarOtp(
  input: SolicitarOtpInput,
  meta: { ip: string },
): Promise<OtpEnviado> {
  const esPersonal = "usuario" in input;
  const userRow = esPersonal
    ? (await db.select().from(usuarios).where(eq(usuarios.usuario, input.usuario)).limit(1))[0]
    : (await db.select().from(usuarios).where(eq(usuarios.cedula, input.cedula)).limit(1))[0];

  const evalAnti = await antifraude.evaluar({
    accion: "otp",
    ip: meta.ip,
    deviceId: input.deviceId,
    cedula: esPersonal ? userRow?.cedula : input.cedula,
  });
  if (!evalAnti.permitido) {
    throw new ErrorDominio("LIMITE_TASA_EXCEDIDO", "Demasiados intentos. Intenta nuevamente más tarde.");
  }
  // Antes de tocar la cuenta: sin canal de envío no se emite ningún código (falla cerrado).
  const canal = obtenerCanalOtp();

  const ahora = new Date();
  let usuarioValidado: typeof usuarios.$inferSelect;
  if (esPersonal) {
    usuarioValidado = await validarCredencialesPersonal(userRow, input.clave, ahora);
  } else {
    if (!userRow || !userRow.roles.includes("ciudadano")) {
      throw new ErrorDominio("RECURSO_NO_ENCONTRADO", "Cédula no registrada en el padrón");
    }
    await validarCuentaDisponible(userRow, ahora, "ciudadano");
    usuarioValidado = userRow;
  }

  const expiraEn = new Date(ahora.getTime() + OTP_TTL_MS);
  const desafioId = randomUUID();
  const flujo = esPersonal ? "personal" : "ciudadano";
  const codigo = canal.generarCodigo();

  await db
    .update(otps)
    .set({ consumidoEn: ahora })
    .where(and(eq(otps.usuarioId, usuarioValidado.id), isNull(otps.consumidoEn)));

  await db.insert(otps).values({
    id: desafioId,
    usuarioId: usuarioValidado.id,
    codigoHash: hashOtp(codigo, desafioId),
    flujo,
    intentos: 0,
    maxIntentos: OTP_MAX_INTENTOS,
    expiraEn,
    creadoEn: ahora,
  });

  let destinoVisible: string | null;
  try {
    destinoVisible = await canal.enviar({
      referencia: desafioId,
      codigo,
      expiraEn,
      contacto: { correo: usuarioValidado.correo, telefono: usuarioValidado.telefono },
    });
  } catch (err) {
    await db.update(otps).set({ consumidoEn: new Date() }).where(eq(otps.id, desafioId));
    await audit.emit({
      tipo: "auth.otp_envio_fallido",
      actor: usuarioValidado.id,
      datos: { flujo, canal: canal.nombre },
    });
    throw err;
  }

  await audit.emit({
    tipo: "auth.otp_emitido",
    actor: usuarioValidado.id,
    datos: { flujo, canal: canal.nombre },
  });

  return {
    destino: destinoVisible ?? enmascararDestino(input),
    expiraEn: expiraEn.toISOString(),
  };
}

async function resolverDesafioOtp(input: VerificarOtp) {
  const identificador = input.identificador.trim();
  const esCedula = Cedula.safeParse(identificador).success;
  const flujoEsperado = esCedula ? "ciudadano" : "personal";
  const userFilter = esCedula
    ? eq(usuarios.cedula, identificador)
    : eq(usuarios.usuario, identificador);

  const rows = await db
    .select({ otp: otps, usuario: usuarios })
    .from(otps)
    .innerJoin(usuarios, eq(otps.usuarioId, usuarios.id))
    .where(and(userFilter, eq(otps.flujo, flujoEsperado), isNull(otps.consumidoEn)))
    .orderBy(desc(otps.creadoEn))
    .limit(1);
  return rows[0] ?? null;
}

async function registrarFalloVerifyAntifraude(
  ip: string,
  identificador: string,
  cedulaConocida?: string,
): Promise<void> {
  const cedula = cedulaConocida ?? (Cedula.safeParse(identificador).success ? identificador : undefined);
  const evalAnti = await antifraude.evaluar({ accion: "verificacion_otp", ip, cedula });
  if (!evalAnti.permitido) {
    throw new ErrorDominio("LIMITE_TASA_EXCEDIDO", "Demasiados intentos. Intenta nuevamente más tarde.");
  }
}

export async function verificarOtp(
  input: VerificarOtp,
  meta: { ip: string },
): Promise<{ sesion: Sesion; token: string }> {
  const encontrado = await resolverDesafioOtp(input);
  if (!encontrado) {
    await registrarFalloVerifyAntifraude(meta.ip, input.identificador.trim());
    throw new ErrorDominio("OTP_INVALIDO", "Código OTP inválido o expirado");
  }

  const { otp, usuario } = encontrado;
  const ahora = new Date();
  await validarCuentaDisponible(usuario, ahora, otp.flujo === "personal" ? "personal" : "ciudadano");

  if (ahora > otp.expiraEn || otp.intentos >= otp.maxIntentos) {
    await db.update(otps).set({ consumidoEn: ahora }).where(eq(otps.id, otp.id));
    await audit.emit({
      tipo: "auth.otp_expirado_o_bloqueado",
      actor: usuario.id,
      datos: { flujo: otp.flujo, intentos: otp.intentos },
    });
    await registrarFalloVerifyAntifraude(meta.ip, input.identificador.trim(), usuario.cedula);
    throw new ErrorDominio("OTP_INVALIDO", "Código OTP expirado o límite de intentos superado");
  }

  const esperado = hashOtp(input.codigo, otp.id);
  if (!verificarHashHex(esperado, otp.codigoHash)) {
    const [actualizado] = await db
      .update(otps)
      .set({ intentos: sql`${otps.intentos} + 1` })
      .where(eq(otps.id, otp.id))
      .returning({ intentos: otps.intentos });

    await audit.emit({
      tipo: "auth.otp_fallido",
      actor: usuario.id,
      datos: { flujo: otp.flujo, intentos: actualizado?.intentos ?? otp.intentos + 1 },
    });
    await registrarFalloVerifyAntifraude(meta.ip, input.identificador.trim(), usuario.cedula);
    throw new ErrorDominio("OTP_INVALIDO", "Código OTP incorrecto");
  }

  const mfa = otp.flujo === "personal";
  await db.update(otps).set({ consumidoEn: ahora }).where(eq(otps.id, otp.id));

  const cambioClave = mfa && exigeCambioClave(usuario);
  const abierta = await abrirSesion(usuario, { mfa, ip: meta.ip, ahora, cambioClave });

  await audit.emit({
    tipo: "auth.sesion_iniciada",
    actor: usuario.id,
    datos: { mfa, roles: abierta.sesion.roles, cambioClave },
  });

  return abierta;
}

async function abrirSesion(
  usuario: typeof usuarios.$inferSelect,
  opciones: { mfa: boolean; ip: string; ahora: Date; cambioClave: boolean },
): Promise<{ sesion: Sesion; token: string }> {
  const { mfa, ip, ahora, cambioClave } = opciones;
  const sesionId = randomUUID();
  const expiraEn = new Date(ahora.getTime() + SESSION_TTL_SECONDS * 1000);

  await db.insert(sesiones).values({
    id: sesionId,
    usuarioId: usuario.id,
    mfa,
    ip,
    expiraEn,
    creadaEn: ahora,
  });

  const roles = usuario.roles as Rol[];
  const token = await firmarSesionToken({ jti: sesionId, sub: usuario.id, roles, mfa, cambioClave }, expiraEn);

  const sesion: Sesion = {
    usuarioId: usuario.id,
    cedula: usuario.cedula,
    nombre: usuario.nombre,
    roles,
    mfa,
    expiraEn: expiraEn.toISOString(),
  };
  return { sesion, token };
}

// Misma regla para la sesión completa y para la de respaldo (lib/identity/respaldo.ts).
export function exigirRoles(rolesUsuario: Rol[], mfa: boolean, rolesRequeridos?: Rol[]): void {
  if (!rolesRequeridos || rolesRequeridos.length === 0) return;
  const tienePermiso = rolesRequeridos.some((rol) => rolesUsuario.includes(rol));
  if (!tienePermiso) {
    throw new ErrorDominio("ACCESO_DENEGADO", "No tienes permisos para realizar esta acción");
  }
  const soloPersonal = !rolesRequeridos.includes("ciudadano");
  if (soloPersonal && !mfa) {
    throw new ErrorDominio("ACCESO_DENEGADO", "Se requiere autenticación MFA de personal");
  }
}

async function auditarDenegacionAcotada(usuarioId: string, rolesRequeridos?: Rol[]): Promise<void> {
  const ahoraMs = Date.now();
  const previa = ultimaAuditoria403.get(usuarioId) ?? 0;
  if (ahoraMs - previa < VENTANA_AUDITORIA_403_MS) return;
  ultimaAuditoria403.set(usuarioId, ahoraMs);
  await audit.emit({
    tipo: "auth.acceso_denegado",
    actor: usuarioId,
    datos: { rolesRequeridos: rolesRequeridos ?? [] },
  });
}

async function cargarSesionVigente(req: Request) {
  const token = extraerCookieDeRequest(req, SESSION_COOKIE_NAME);
  const payload = await verificarSesionToken(token);
  if (!payload) {
    throw new ErrorDominio("NO_AUTENTICADO", "Debes iniciar sesión para continuar");
  }

  const rows = await db
    .select({ sesion: sesiones, usuario: usuarios })
    .from(sesiones)
    .innerJoin(usuarios, eq(sesiones.usuarioId, usuarios.id))
    .where(eq(sesiones.id, payload.jti))
    .limit(1);

  const registro = rows[0];
  const ahora = new Date();
  if (!registro || registro.sesion.revocadaEn !== null || ahora > registro.sesion.expiraEn) {
    throw new ErrorDominio("NO_AUTENTICADO", "Sesión expirada o cerrada");
  }

  if (
    !registro.usuario.activo ||
    (registro.usuario.bloqueadoHasta !== null && ahora < registro.usuario.bloqueadoHasta)
  ) {
    throw new ErrorDominio("NO_AUTENTICADO", "Cuenta suspendida o bloqueada temporalmente");
  }
  return { ...registro, ahora };
}

export async function obtenerSesion(req: Request, rolesRequeridos?: Rol[]): Promise<Sesion> {
  const registro = await cargarSesionVigente(req);
  const rolesUsuario = registro.usuario.roles as Rol[];
  try {
    exigirClaveVigente(exigeCambioClave(registro.usuario), rolesRequeridos);
    exigirRoles(rolesUsuario, registro.sesion.mfa, rolesRequeridos);
  } catch (err) {
    await auditarDenegacionAcotada(registro.usuario.id, rolesRequeridos);
    throw err;
  }

  return {
    usuarioId: registro.usuario.id,
    cedula: registro.usuario.cedula,
    nombre: registro.usuario.nombre,
    roles: rolesUsuario,
    mfa: registro.sesion.mfa,
    expiraEn: registro.sesion.expiraEn.toISOString(),
  };
}

/**
 * Nueva expiración al renovar, o null si no corresponde. Solo se renueva en la segunda mitad de
 * la vida del token (si el cliente insiste antes no hay escrituras ni eventos) y nunca más allá
 * de creadaEn + SESION_DURACION_MAXIMA_SECONDS.
 */
export function calcularRenovacion(sesion: { creadaEn: Date; expiraEn: Date }, ahora: Date): Date | null {
  const restanteMs = sesion.expiraEn.getTime() - ahora.getTime();
  if (restanteMs > (SESSION_TTL_SECONDS * 1000) / 2) return null;
  const topeMs = sesion.creadaEn.getTime() + SESION_DURACION_MAXIMA_SECONDS * 1000;
  const propuestaMs = Math.min(ahora.getTime() + SESSION_TTL_SECONDS * 1000, topeMs);
  return propuestaMs > sesion.expiraEn.getTime() ? new Date(propuestaMs) : null;
}

// Renovación de la sesión (P2.1 del plan de seguridad). Pasa por la base como requireSession:
// una sesión revocada o una cuenta suspendida o bloqueada no se renueva, y el token nuevo lleva
// los roles y el cambio de clave pendiente que tenga la cuenta ahora. Mismo jti: cerrar sesión
// o el kill-switch siguen revocándola. Devuelve token null si todavía no toca renovar.
export async function renovarSesion(req: Request): Promise<{ sesion: Sesion; token: string | null }> {
  const { sesion: fila, usuario, ahora } = await cargarSesionVigente(req);
  const roles = usuario.roles as Rol[];
  const base = { usuarioId: usuario.id, cedula: usuario.cedula, nombre: usuario.nombre, roles, mfa: fila.mfa };

  const expiraEn = calcularRenovacion(fila, ahora);
  if (!expiraEn) {
    return { sesion: { ...base, expiraEn: fila.expiraEn.toISOString() }, token: null };
  }

  const renovada = await db
    .update(sesiones)
    .set({ expiraEn })
    .where(and(eq(sesiones.id, fila.id), isNull(sesiones.revocadaEn)))
    .returning({ id: sesiones.id });
  if (renovada.length === 0) {
    throw new ErrorDominio("NO_AUTENTICADO", "Sesión expirada o cerrada");
  }

  const cambioClave = fila.mfa && exigeCambioClave(usuario);
  const token = await firmarSesionToken(
    { jti: fila.id, sub: usuario.id, roles, mfa: fila.mfa, cambioClave },
    expiraEn,
  );
  await audit.emit({
    tipo: "auth.sesion_renovada",
    actor: usuario.id,
    datos: { expiraEn: expiraEn.toISOString(), cambioClave },
  });
  return { sesion: { ...base, expiraEn: expiraEn.toISOString() }, token };
}

// Cambio de contraseña del propio personal. Funciona también con el cambio pendiente: es lo
// único que esa sesión puede hacer. Al terminar se cierran todas las sesiones de la cuenta
// y se abre una nueva sin la marca de cambio pendiente.
export async function cambiarClave(
  req: Request,
  input: CambiarClaveInput,
  meta: { ip: string },
): Promise<{ sesion: Sesion; token: string }> {
  const { sesion: sesionActual, usuario, ahora } = await cargarSesionVigente(req);
  if (!usuario.claveHash || !tieneRolPersonal(usuario.roles) || !sesionActual.mfa) {
    throw new ErrorDominio("ACCESO_DENEGADO", "Solo el personal con ingreso MFA puede cambiar su contraseña");
  }

  if (!verificarClave(input.claveActual, usuario.claveHash)) {
    await registrarFalloClavePersonal(usuario, ahora, "cambio_clave");
    throw new ErrorDominio("VALIDACION_INVALIDA", "La contraseña actual no es correcta");
  }
  if (verificarClave(input.claveNueva, usuario.claveHash)) {
    throw new ErrorDominio("VALIDACION_INVALIDA", "La contraseña nueva debe ser distinta de la actual");
  }
  const fallas = incumplimientosClave(input.claveNueva, usuario);
  if (fallas.length > 0) {
    throw new ErrorDominio("VALIDACION_INVALIDA", `La contraseña nueva no cumple la política: ${fallas.join("; ")}`);
  }

  const forzado = usuario.debeCambiarClave;
  await db
    .update(usuarios)
    .set({
      claveHash: hashClave(input.claveNueva),
      debeCambiarClave: false,
      claveActualizadaEn: ahora,
      intentosClaveFallidos: 0,
      bloqueadoHasta: null,
    })
    .where(eq(usuarios.id, usuario.id));

  const cerradas = await db
    .update(sesiones)
    .set({ revocadaEn: ahora })
    .where(and(eq(sesiones.usuarioId, usuario.id), isNull(sesiones.revocadaEn)))
    .returning({ id: sesiones.id });

  const abierta = await abrirSesion(
    { ...usuario, debeCambiarClave: false },
    { mfa: true, ip: meta.ip, ahora, cambioClave: false },
  );

  await audit.emit({
    tipo: "auth.clave_cambiada",
    actor: usuario.id,
    datos: { forzado, sesionesCerradas: cerradas.length },
  });

  return abierta;
}

export async function cerrarSesion(req: Request): Promise<void> {
  const token = extraerCookieDeRequest(req, SESSION_COOKIE_NAME);
  const payload = await verificarSesionToken(token);
  if (!payload) return;

  await db
    .update(sesiones)
    .set({ revocadaEn: new Date() })
    .where(and(eq(sesiones.id, payload.jti), isNull(sesiones.revocadaEn)));

  await audit.emit({
    tipo: "auth.sesion_cerrada",
    actor: payload.sub,
  });
}

const CONTENCION_POR_DEFECTO: ContencionUsuarioInput = { accion: "revocar_sesiones" };

export async function revocarSesionesDeUsuario(
  usuarioId: string,
  actorId: string,
  input?: ContencionUsuarioInput,
): Promise<{ usuarioId: string; revocadas: number; activo: boolean; debeCambiarClave: boolean }> {
  const { accion, motivo } = input ?? CONTENCION_POR_DEFECTO;
  const [objetivo] = await db.select().from(usuarios).where(eq(usuarios.id, usuarioId)).limit(1);
  if (!objetivo) {
    throw new ErrorDominio("RECURSO_NO_ENCONTRADO", "Usuario no encontrado");
  }
  if (accion === "suspender" && objetivo.id === actorId) {
    throw new ErrorDominio("AUTOAPROBACION_PROHIBIDA", "No puedes suspender tu propia cuenta");
  }
  const usaClave = objetivo.claveHash !== null;
  if (accion === "forzar_cambio_clave" && !usaClave) {
    throw new ErrorDominio("VALIDACION_INVALIDA", "Esta cuenta no ingresa con contraseña");
  }

  const ahora = new Date();
  let revocadas = 0;
  let activo = objetivo.activo;
  let debeCambiarClave = objetivo.debeCambiarClave;

  if (accion === "reactivar") {
    // Playbook 1: una cuenta suspendida o bloqueada vuelve con rotación de clave obligatoria.
    debeCambiarClave = debeCambiarClave || usaClave;
    await db
      .update(usuarios)
      .set({ activo: true, intentosClaveFallidos: 0, bloqueadoHasta: null, debeCambiarClave })
      .where(eq(usuarios.id, objetivo.id));
    activo = true;
  } else {
    const cerradas = await db
      .update(sesiones)
      .set({ revocadaEn: ahora })
      .where(and(eq(sesiones.usuarioId, objetivo.id), isNull(sesiones.revocadaEn)))
      .returning({ id: sesiones.id });
    revocadas = cerradas.length;

    if (accion === "suspender") {
      await db.update(usuarios).set({ activo: false }).where(eq(usuarios.id, objetivo.id));
      activo = false;
    }
    if (accion === "forzar_cambio_clave") {
      await db.update(usuarios).set({ debeCambiarClave: true }).where(eq(usuarios.id, objetivo.id));
      debeCambiarClave = true;
    }
  }

  await audit.emit({
    tipo: `auth.${accion}`,
    actor: actorId,
    datos: {
      usuarioObjetivo: objetivo.id,
      revocadas,
      activo,
      debeCambiarClave,
      conMotivo: Boolean(motivo),
    },
  });

  return { usuarioId: objetivo.id, revocadas, activo, debeCambiarClave };
}

export interface CuentaPersonal {
  id: string;
  usuario: string;
  nombre: string;
  roles: Rol[];
  sedeId: string | null;
  activo: boolean;
  bloqueadoHasta: string | null;
  debeCambiarClave: boolean;
  sesionesActivas: number;
}

// Cuentas del personal para el panel de contención (solo supervisor). Sin cédula ni clave.
export async function listarPersonal(): Promise<CuentaPersonal[]> {
  const activas = db
    .select({ usuarioId: sesiones.usuarioId, total: sql<number>`count(*)::int`.as("total") })
    .from(sesiones)
    .where(and(isNull(sesiones.revocadaEn), gt(sesiones.expiraEn, new Date())))
    .groupBy(sesiones.usuarioId)
    .as("activas");
  const filas = await db
    .select({
      id: usuarios.id,
      usuario: usuarios.usuario,
      nombre: usuarios.nombre,
      roles: usuarios.roles,
      sedeId: usuarios.sedeId,
      activo: usuarios.activo,
      bloqueadoHasta: usuarios.bloqueadoHasta,
      debeCambiarClave: usuarios.debeCambiarClave,
      sesionesActivas: activas.total,
    })
    .from(usuarios)
    .leftJoin(activas, eq(activas.usuarioId, usuarios.id))
    .where(isNotNull(usuarios.usuario))
    .orderBy(asc(usuarios.usuario));
  return filas.map((f) => ({
    ...f,
    usuario: f.usuario ?? "",
    roles: f.roles as Rol[],
    bloqueadoHasta: f.bloqueadoHasta?.toISOString() ?? null,
    sesionesActivas: f.sesionesActivas ?? 0,
  }));
}
