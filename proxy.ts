import { type NextRequest, NextResponse } from "next/server";
import { apiError, type Rol } from "@/lib/contracts";
import { SESSION_COOKIE_NAME, verificarSesionToken } from "@/lib/identity/jwt";

const ROLES_PERSONAL: ReadonlySet<Rol> = new Set(["rtv", "ventanilla", "supervisor", "auditor"]);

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
  ["/staff", ["supervisor"]],
];

const RUTAS_API_GET_PUBLICAS = new Set([
  "/api/salud",
  "/api/turnos/tablero",
  "/api/turnos/sedes",
  "/api/pagos/calendario",
  "/api/integracion/estado",
]);

function esRutaApiPublica(pathname: string, method: string): boolean {
  if (pathname.startsWith("/api/auth/")) return true;
  if (method === "GET" && RUTAS_API_GET_PUBLICAS.has(pathname)) return true;
  if (method === "POST" && pathname === "/api/privacidad/solicitudes") return true;
  return false;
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

export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (pathname === "/staff/ingresar" || pathname.startsWith("/staff/ingresar/")) {
    return NextResponse.next();
  }

  if (pathname.startsWith("/api/")) {
    if (esRutaApiPublica(pathname, req.method)) {
      return NextResponse.next();
    }
    const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
    const payload = await verificarSesionToken(token);
    if (!payload) {
      return apiError("NO_AUTENTICADO", "Debes iniciar sesión para continuar");
    }
    return NextResponse.next();
  }

  if (pathname === "/staff" || pathname.startsWith("/staff/")) {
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

    const rolesPermitidos = rolesRequeridosParaStaff(pathname);
    if (rolesPermitidos && !payload.roles.some((r) => rolesPermitidos.includes(r))) {
      return NextResponse.redirect(new URL(inicioDePersonal(payload.roles), req.url));
    }
  }

  return NextResponse.next();
}

export const config = { matcher: ["/staff/:path*", "/api/:path*"] };
