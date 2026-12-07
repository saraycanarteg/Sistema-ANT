import { randomUUID } from "node:crypto";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { z } from "zod";
import { antifraude } from "@/lib/antifraude";
import { audit } from "@/lib/audit";
import { Cedula, ErrorDominio, type Rol, type Sesion } from "@/lib/contracts";
import { OTP_DEMO } from "@/lib/contracts/seed";
import { db } from "@/lib/db";
import { hashOtp, verificarClave, verificarHashHex } from "./crypto";
import {
  extraerCookieDeRequest,
  firmarSesionToken,
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  verificarSesionToken,
} from "./jwt";
import { otps, sesiones, usuarios } from "./schema";

const OTP_TTL_MS = 5 * 60_000;
const OTP_MAX_INTENTOS = 3;
const ROLES_PERSONAL: ReadonlySet<Rol> = new Set(["rtv", "ventanilla", "supervisor", "auditor"]);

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

const CodigoOtp = z.string().regex(/^\d{6}$/, "El código OTP debe tener 6 dígitos");

export const VerificarOtpSchema = z.union([
  z.object({
    desafioId: z.string().min(1),
    codigo: CodigoOtp,
  }),
  z.object({
    cedula: Cedula,
    codigo: CodigoOtp,
  }),
  z.object({
    usuario: z.string().trim().min(1),
    codigo: CodigoOtp,
  }),
]);
export type VerificarOtpInput = z.infer<typeof VerificarOtpSchema>;

export function tieneRolPersonal(roles: readonly string[]): boolean {
  return roles.some((r) => ROLES_PERSONAL.has(r as Rol));
}

export function esPeticionHttps(req: Request): boolean {
  const proto = req.headers.get("x-forwarded-proto");
  if (proto) return proto.split(",")[0].trim() === "https";
  return req.url.startsWith("https://");
}

export async function solicitarOtp(
  input: SolicitarOtpInput,
  meta: { ip: string },
): Promise<{ ok: true; desafioId: string; expiraEn: string; canal: "demo" | "mfa_demo" }> {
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

  if (esPersonal) {
    if (
      !userRow ||
      !userRow.claveHash ||
      !tieneRolPersonal(userRow.roles) ||
      !verificarClave(input.clave, userRow.claveHash)
    ) {
      await audit.emit({
        tipo: "auth.clave_invalida",
        actor: userRow?.id ?? "anonimo",
        datos: { flujo: "personal" },
      });
      throw new ErrorDominio("NO_AUTENTICADO", "Usuario o contraseña incorrectos");
    }
  } else {
    if (!userRow || !userRow.roles.includes("ciudadano")) {
      throw new ErrorDominio("RECURSO_NO_ENCONTRADO", "Cédula no registrada en el padrón");
    }
  }

  const ahora = new Date();
  const expiraEn = new Date(ahora.getTime() + OTP_TTL_MS);
  const desafioId = randomUUID();
  const flujo = esPersonal ? "personal" : "ciudadano";

  await db
    .update(otps)
    .set({ consumidoEn: ahora })
    .where(and(eq(otps.usuarioId, userRow.id), isNull(otps.consumidoEn)));

  await db.insert(otps).values({
    id: desafioId,
    usuarioId: userRow.id,
    codigoHash: hashOtp(OTP_DEMO, desafioId),
    flujo,
    intentos: 0,
    maxIntentos: OTP_MAX_INTENTOS,
    expiraEn,
    creadoEn: ahora,
  });

  await audit.emit({
    tipo: "auth.otp_emitido",
    actor: userRow.id,
    datos: { flujo },
  });

  return {
    ok: true,
    desafioId,
    expiraEn: expiraEn.toISOString(),
    canal: esPersonal ? "mfa_demo" : "demo",
  };
}

async function resolverDesafioOtp(input: VerificarOtpInput) {
  if ("desafioId" in input) {
    const rows = await db
      .select({ otp: otps, usuario: usuarios })
      .from(otps)
      .innerJoin(usuarios, eq(otps.usuarioId, usuarios.id))
      .where(and(eq(otps.id, input.desafioId), isNull(otps.consumidoEn)))
      .limit(1);
    return rows[0] ?? null;
  }

  const flujoEsperado = "usuario" in input ? "personal" : "ciudadano";
  const userFilter =
    "usuario" in input ? eq(usuarios.usuario, input.usuario) : eq(usuarios.cedula, input.cedula);

  const rows = await db
    .select({ otp: otps, usuario: usuarios })
    .from(otps)
    .innerJoin(usuarios, eq(otps.usuarioId, usuarios.id))
    .where(and(userFilter, eq(otps.flujo, flujoEsperado), isNull(otps.consumidoEn)))
    .orderBy(desc(otps.creadoEn))
    .limit(1);
  return rows[0] ?? null;
}

export async function verificarOtp(
  input: VerificarOtpInput,
  meta: { ip: string },
): Promise<{ sesion: Sesion; token: string }> {
  const encontrado = await resolverDesafioOtp(input);
  if (!encontrado) {
    throw new ErrorDominio("OTP_INVALIDO", "Código OTP inválido o expirado");
  }

  const { otp, usuario } = encontrado;
  const ahora = new Date();

  if (ahora > otp.expiraEn || otp.intentos >= otp.maxIntentos) {
    await db.update(otps).set({ consumidoEn: ahora }).where(eq(otps.id, otp.id));
    await audit.emit({
      tipo: "auth.otp_expirado_o_bloqueado",
      actor: usuario.id,
      datos: { flujo: otp.flujo, intentos: otp.intentos },
    });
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
    throw new ErrorDominio("OTP_INVALIDO", "Código OTP incorrecto");
  }

  const mfa = otp.flujo === "personal";
  const sesionId = randomUUID();
  const expiraEn = new Date(ahora.getTime() + SESSION_TTL_SECONDS * 1000);

  await db.update(otps).set({ consumidoEn: ahora }).where(eq(otps.id, otp.id));
  await db.insert(sesiones).values({
    id: sesionId,
    usuarioId: usuario.id,
    mfa,
    ip: meta.ip,
    expiraEn,
    creadaEn: ahora,
  });

  const roles = usuario.roles as Rol[];
  const token = await firmarSesionToken({
    jti: sesionId,
    sub: usuario.id,
    roles,
    mfa,
  });

  await audit.emit({
    tipo: "auth.sesion_iniciada",
    actor: usuario.id,
    datos: { mfa, roles },
  });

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

export async function obtenerSesion(req: Request, rolesRequeridos?: Rol[]): Promise<Sesion> {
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

  const rolesUsuario = registro.usuario.roles as Rol[];
  if (rolesRequeridos && rolesRequeridos.length > 0) {
    const tienePermiso = rolesRequeridos.some((rol) => rolesUsuario.includes(rol));
    if (!tienePermiso) {
      throw new ErrorDominio("ACCESO_DENEGADO", "No tienes permisos para realizar esta acción");
    }
    const soloPersonal = !rolesRequeridos.includes("ciudadano");
    if (soloPersonal && !registro.sesion.mfa) {
      throw new ErrorDominio("ACCESO_DENEGADO", "Se requiere autenticación MFA de personal");
    }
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
