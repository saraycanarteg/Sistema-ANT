import { type NextRequest, NextResponse } from "next/server";
import { apiError } from "@/lib/contracts";
import {
  esRutaApiPublica,
  inicioDePersonal,
  ROLES_PERSONAL,
  RUTAS_API_CON_CAMBIO_CLAVE,
  rolesRequeridosParaApi,
  rolesRequeridosParaStaff,
} from "@/lib/identity/acceso";
import { MENSAJE_CAMBIO_CLAVE, SESSION_COOKIE_NAME, verificarSesionToken } from "@/lib/identity/jwt";

async function manejarRutaApi(req: NextRequest, pathname: string) {
  if (esRutaApiPublica(pathname, req.method)) {
    return NextResponse.next();
  }
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const payload = await verificarSesionToken(token);
  if (!payload) {
    return apiError("NO_AUTENTICADO", "Debes iniciar sesión para continuar");
  }
  if (payload.cambioClave && !RUTAS_API_CON_CAMBIO_CLAVE.has(pathname)) {
    return apiError("ACCESO_DENEGADO", MENSAJE_CAMBIO_CLAVE);
  }

  const rolesPermitidos = rolesRequeridosParaApi(pathname, req.method);
  if (!rolesPermitidos) {
    return NextResponse.next();
  }

  const tieneRol = payload.roles.some((rol) => rolesPermitidos.includes(rol));
  const soloPersonal = !rolesPermitidos.includes("ciudadano");
  if (!tieneRol || (soloPersonal && !payload.mfa)) {
    return apiError("ACCESO_DENEGADO", "No tienes permisos para realizar esta acción");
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
