import { type NextRequest, NextResponse } from "next/server";
import { registrarDenegacion } from "@/lib/audit";
import { apiError } from "@/lib/contracts";
import { ipDe } from "@/lib/contracts/http";
import {
  esRutaApiPublica,
  inicioDePersonal,
  ROLES_PERSONAL,
  RUTAS_API_CON_CAMBIO_CLAVE,
  rolesRequeridosParaApi,
  rolesRequeridosParaStaff,
} from "@/lib/identity/acceso";
import { MENSAJE_CAMBIO_CLAVE, SESSION_COOKIE_NAME, verificarSesionToken } from "@/lib/identity/jwt";

// El cliente llama /api/auth/me al cargar cada página para saber si hay sesión: el 401 de un
// visitante sin ingresar es tráfico normal, no un acceso denegado que valga la pena auditar.
const RUTAS_SIN_REGISTRO_401: ReadonlySet<string> = new Set(["/api/auth/me"]);

// Responde 401/403 y lo deja en la bitácora agrupado por origen (lib/audit/denegaciones.ts:
// mil rechazos de un escaneo dejan dos eventos). registrarDenegacion nunca lanza ni espera.
function rechazar(
  req: NextRequest,
  pathname: string,
  codigo: "NO_AUTENTICADO" | "ACCESO_DENEGADO",
  mensaje: string,
  actor?: string,
) {
  if (codigo !== "NO_AUTENTICADO" || !RUTAS_SIN_REGISTRO_401.has(pathname)) {
    registrarDenegacion({ codigo, ruta: pathname, ip: ipDe(req), actor });
  }
  return apiError(codigo, mensaje);
}

async function manejarRutaApi(req: NextRequest, pathname: string) {
  if (esRutaApiPublica(pathname, req.method)) {
    return NextResponse.next();
  }
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const payload = await verificarSesionToken(token);
  if (!payload) {
    return rechazar(req, pathname, "NO_AUTENTICADO", "Debes iniciar sesión para continuar");
  }
  if (payload.cambioClave && !RUTAS_API_CON_CAMBIO_CLAVE.has(pathname)) {
    return rechazar(req, pathname, "ACCESO_DENEGADO", MENSAJE_CAMBIO_CLAVE, payload.sub);
  }

  const rolesPermitidos = rolesRequeridosParaApi(pathname, req.method);
  if (!rolesPermitidos) {
    return NextResponse.next();
  }

  const tieneRol = payload.roles.some((rol) => rolesPermitidos.includes(rol));
  const soloPersonal = !rolesPermitidos.includes("ciudadano");
  if (!tieneRol || (soloPersonal && !payload.mfa)) {
    return rechazar(req, pathname, "ACCESO_DENEGADO", "No tienes permisos para realizar esta acción", payload.sub);
  }
  return NextResponse.next();
}

async function manejarRutaStaff(req: NextRequest, pathname: string) {
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const payload = await verificarSesionToken(token);
  const esPersonal =
    payload !== null &&
    payload.mfa &&
    payload.roles.some((rol) => ROLES_PERSONAL.has(rol));

  if (!esPersonal) {
    const loginUrl = new URL("/staff/ingresar", req.url);
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }
  if (payload.cambioClave) {
    const cambioUrl = new URL("/staff/ingresar", req.url);
    cambioUrl.searchParams.set("cambiar-clave", "1");
    cambioUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(cambioUrl);
  }

  const rolesPermitidos = rolesRequeridosParaStaff(pathname);
  if (rolesPermitidos && !payload.roles.some((r) => rolesPermitidos.includes(r))) {
    return NextResponse.redirect(new URL(inicioDePersonal(payload.roles), req.url));
  }
  return NextResponse.next();
}

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (pathname === "/staff/ingresar" || pathname.startsWith("/staff/ingresar/")) {
    return NextResponse.next();
  }
  if (pathname.startsWith("/api/")) {
    return manejarRutaApi(req, pathname);
  }
  if (pathname === "/staff" || pathname.startsWith("/staff/")) {
    return manejarRutaStaff(req, pathname);
  }
  return NextResponse.next();
}

export const config = { matcher: ["/staff/:path*", "/api/:path*"] };
