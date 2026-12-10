import { SignJWT, jwtVerify } from "jose";
import type { Rol } from "@/lib/contracts";

export const SESSION_COOKIE_NAME = "ant_session";
// Vida del token. Mientras se usa, el cliente lo renueva con POST /api/auth/renovar; sin
// identidad no hay renovación, así que en modo degradado una sesión revocada sirve como
// máximo este tiempo (P2.1 del plan de seguridad).
export const SESSION_TTL_SECONDS = 10 * 60;
// Tope de una sesión aunque se renueve: una jornada. Después hay que ingresar otra vez.
export const SESION_DURACION_MAXIMA_SECONDS = 8 * 60 * 60;
export const MENSAJE_CAMBIO_CLAVE = "Debes cambiar tu contraseña antes de continuar";

export interface SessionTokenPayload {
  jti: string;
  sub: string;
  roles: Rol[];
  mfa: boolean;
  /** Personal con clave sembrada o reactivada: solo puede cambiarla (claim "cc"). */
  cambioClave?: boolean;
}

const MIN_SECRET_BYTES = 32;

let cachedSecretKey: Uint8Array | null = null;
let cachedSecretRaw: string | undefined;

export function getSessionSecretKey(): Uint8Array {
  const secret = process.env.SESSION_SECRET;
  if (!secret || Buffer.byteLength(secret, "utf8") < MIN_SECRET_BYTES) {
    throw new Error("SESSION_SECRET debe estar definida y tener al menos 32 bytes");
  }
  if (cachedSecretKey && cachedSecretRaw === secret) {
    return cachedSecretKey;
  }
  cachedSecretRaw = secret;
  cachedSecretKey = new TextEncoder().encode(secret);
  return cachedSecretKey;
}

/** Firma el token de sesión; `expiraEn` debe coincidir con identidad.sesiones.expiraEn. */
export async function firmarSesionToken(payload: SessionTokenPayload, expiraEn?: Date): Promise<string> {
  const claims = payload.cambioClave
    ? { roles: payload.roles, mfa: payload.mfa, cc: true }
    : { roles: payload.roles, mfa: payload.mfa };
  return await new SignJWT(claims)
    .setProtectedHeader({ alg: "HS256" })
    .setJti(payload.jti)
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime(expiraEn ? Math.floor(expiraEn.getTime() / 1000) : `${SESSION_TTL_SECONDS}s`)
    .sign(getSessionSecretKey());
}

export async function verificarSesionToken(
  token: string | undefined,
): Promise<SessionTokenPayload | null> {
  if (!token) return null;
  const key = getSessionSecretKey();
  try {
    const { payload } = await jwtVerify(token, key, {
      algorithms: ["HS256"],
    });
    if (
      typeof payload.jti !== "string" ||
      typeof payload.sub !== "string" ||
      !Array.isArray(payload.roles) ||
      typeof payload.mfa !== "boolean"
    ) {
      return null;
    }
    return {
      jti: payload.jti,
      sub: payload.sub,
      roles: payload.roles as Rol[],
      mfa: payload.mfa,
      cambioClave: payload.cc === true,
    };
  } catch {
    return null;
  }
}

export function extraerCookieDeRequest(req: Request, nombre: string): string | undefined {
  const header = req.headers.get("cookie");
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === nombre) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return undefined;
}
