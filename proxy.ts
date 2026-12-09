import { type NextRequest, NextResponse } from "next/server";
import { apiError, type Rol } from "@/lib/contracts";
import { MENSAJE_CAMBIO_CLAVE, SESSION_COOKIE_NAME, verificarSesionToken } from "@/lib/identity/jwt";

const ROLES_PERSONAL: ReadonlySet<Rol> = new Set(["rtv", "ventanilla", "supervisor", "auditor"]);

// Con el cambio de clave pendiente (claim "cc" del JWT) solo se puede consultar la sesión,
// cambiar la clave o salir; las páginas /staff/* llevan al formulario de cambio.
const RUTAS_API_CON_CAMBIO_CLAVE = new Set(["/api/auth/me", "/api/auth/clave"]);

const INICIO_POR_ROL: Record<Rol, string> = {
  ciudadano: "/tramites",
  rtv: "/staff/rtv",
  ventanilla: "/staff/ventanilla",
  supervisor: "/staff",
  auditor: "/staff/auditoria",
};

const ROLES_POR_PAGINA_STAFF: [string, readonly Rol[]][] = [
  ["/staff/rtv", ["rtv", "supervisor", "auditor"]],
  ["/staff/ventanilla", ["ventanilla", "supervisor"]],
  ["/staff/turnos", ["supervisor"]],
  ["/staff/pagos", ["supervisor"]],
  ["/staff/integracion", ["supervisor"]],
  ["/staff/historico", ["ventanilla", "supervisor", "auditor"]],
  ["/staff/excepciones", ["ventanilla", "supervisor", "auditor"]],
  ["/staff/auditoria", ["auditor", "supervisor"]],
  ["/staff/privacidad", ["auditor"]],
  ["/staff/cuentas", ["supervisor"]],
  ["/staff", ["supervisor"]],
];

const RUTAS_API_GET_PUBLICAS = new Set([
  "/api/salud",
  "/api/turnos/tablero",
  "/api/turnos/sedes",
  "/api/pagos/calendario",
  "/api/integracion/estado",
]);

const RUTAS_API_POST_PUBLICAS = new Set([
  "/api/auth/otp",
  "/api/auth/verify",
  "/api/auth/logout",
  "/api/privacidad/solicitudes",
]);

interface ReglaApi {
  match: (pathname: string, method: string) => boolean;
  roles: readonly Rol[];
}

const REGLAS_API: readonly ReglaApi[] = [
  { match: (p) => p === "/api/auth/usuarios" || p.startsWith("/api/auth/usuarios/"), roles: ["supervisor"] },
  { match: (p) => p === "/api/auth/clave", roles: ["rtv", "ventanilla", "supervisor", "auditor"] },
  { match: (p) => p === "/api/rtv/dia", roles: ["rtv", "supervisor", "auditor"] },
  { match: (p) => p.startsWith("/api/rtv/"), roles: ["rtv"] },
  { match: (p) => p.startsWith("/api/excepciones/") && p.endsWith("/aprobar"), roles: ["supervisor"] },
  { match: (p) => p.startsWith("/api/excepciones/") && p.endsWith("/revisar"), roles: ["auditor"] },
  { match: (p, m) => p === "/api/excepciones" && m === "GET", roles: ["ventanilla", "supervisor", "auditor"] },
  { match: (p, m) => p === "/api/excepciones" && m === "POST", roles: ["ventanilla", "supervisor"] },
  { match: (p) => p === "/api/registro/cierre", roles: ["ventanilla", "supervisor"] },
  { match: (p) => p.startsWith("/api/registro/historico/"), roles: ["ventanilla", "supervisor", "auditor"] },
  { match: (p) => p === "/api/integracion/outbox", roles: ["supervisor", "auditor"] },
  { match: (p) => p === "/api/integracion/legado" || p === "/api/integracion/procesar", roles: ["supervisor"] },
  { match: (p) => p === "/api/pagos/dia", roles: ["supervisor", "auditor"] },
  { match: (p) => p === "/api/pagos/fuentes", roles: ["supervisor"] },
  { match: (p) => p === "/api/pagos/ordenes" || p.startsWith("/api/pagos/ordenes/"), roles: ["ciudadano"] },
  { match: (p) => p === "/api/turnos/del-dia", roles: ["rtv", "ventanilla", "supervisor", "auditor"] },
  { match: (p) => p === "/api/turnos/capacidad", roles: ["supervisor"] },
  { match: (p) => p === "/api/turnos/slots", roles: ["ciudadano"] },
  { match: (p, m) => p === "/api/turnos" && m === "POST", roles: ["ciudadano"] },
  {
    match: (p) =>
      p.startsWith("/api/turnos/") &&
      (p.endsWith("/cancelar") || p.endsWith("/reprogramar") || p.endsWith("/lista-espera")),
    roles: ["ciudadano"],
  },
  { match: (p) => p === "/api/tramites/mis", roles: ["ciudadano"] },
  { match: (p, m) => p === "/api/tramites" && m === "POST", roles: ["ciudadano"] },
  { match: (p) => p.startsWith("/api/auditoria/"), roles: ["auditor", "supervisor"] },
  { match: (p) => p.startsWith("/api/privacidad/solicitudes"), roles: ["auditor"] },
];

function esRutaApiPublica(pathname: string, method: string): boolean {
  if (method === "GET" && RUTAS_API_GET_PUBLICAS.has(pathname)) return true;
  if (method === "POST" && RUTAS_API_POST_PUBLICAS.has(pathname)) return true;
  return false;
}

function rolesRequeridosParaApi(pathname: string, method: string): readonly Rol[] | null {
  const regla = REGLAS_API.find((r) => r.match(pathname, method));
  return regla ? regla.roles : null;
}

function rolesRequeridosParaStaff(pathname: string): readonly Rol[] | null {
  for (const [prefijo, roles] of ROLES_POR_PAGINA_STAFF) {
    if (prefijo === "/staff") {
      if (pathname === "/staff") return roles;
      continue;
    }
    if (pathname === prefijo || pathname.startsWith(`${prefijo}/`)) return roles;
  }
  return null;
}

function inicioDePersonal(roles: readonly Rol[]): string {
  const rolPersonal = roles.find((r) => ROLES_PERSONAL.has(r));
  return rolPersonal ? INICIO_POR_ROL[rolPersonal] : "/staff/ingresar";
}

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
