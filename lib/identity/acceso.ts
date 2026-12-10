import type { Rol } from "@/lib/contracts";

// Matriz de acceso que aplica proxy.ts (segunda capa: cada handler vuelve a exigir sus roles con
// requireSession). Toda ruta de app/api debe ser pública o tener una regla aquí: la prueba
// "toda ruta de app/api está en la matriz del proxy" de seguridad.test.ts falla si falta alguna.

export const ROLES_PERSONAL: ReadonlySet<Rol> = new Set(["rtv", "ventanilla", "supervisor", "auditor"]);
const CUALQUIER_ROL: readonly Rol[] = ["ciudadano", "rtv", "ventanilla", "supervisor", "auditor"];

// Con el cambio de clave pendiente (claim "cc" del JWT) solo se puede consultar o renovar la
// sesión, cambiar la clave o salir; las páginas /staff/* llevan al formulario de cambio.
export const RUTAS_API_CON_CAMBIO_CLAVE: ReadonlySet<string> = new Set([
  "/api/auth/me",
  "/api/auth/renovar",
  "/api/auth/clave",
]);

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
  { match: (p) => p === "/api/auth/me" || p === "/api/auth/renovar", roles: CUALQUIER_ROL },
  { match: (p) => p === "/api/auth/usuarios" || p.startsWith("/api/auth/usuarios/"), roles: ["supervisor"] },
  { match: (p) => p === "/api/auth/clave", roles: ["rtv", "ventanilla", "supervisor", "auditor"] },
  { match: (p) => p === "/api/rtv/dia", roles: ["rtv", "supervisor", "auditor"] },
  { match: (p) => p.startsWith("/api/rtv/"), roles: ["rtv"] },
  { match: (p) => p.startsWith("/api/excepciones/") && p.endsWith("/aprobar"), roles: ["supervisor"] },
  { match: (p) => p.startsWith("/api/excepciones/") && p.endsWith("/revisar"), roles: ["auditor"] },
  { match: (p, m) => p === "/api/excepciones" && m === "GET", roles: ["ventanilla", "supervisor", "auditor"] },
  { match: (p, m) => p === "/api/excepciones" && m === "POST", roles: ["ventanilla", "supervisor"] },
  { match: (p) => p === "/api/registro/cierre", roles: ["ventanilla", "supervisor"] },
  { match: (p, m) => p === "/api/registro/anulacion" && m === "POST", roles: ["supervisor"] },
  { match: (p) => p.startsWith("/api/registro/historico/"), roles: ["ventanilla", "supervisor", "auditor"] },
  {
    match: (p, m) => /^\/api\/registro\/documento\/[^/]+$/.test(p) && m === "GET",
    roles: ["ciudadano", "ventanilla", "supervisor", "auditor"],
  },
  {
    match: (p, m) => /^\/api\/registro\/matriculas\/[^/]+$/.test(p) && m === "GET",
    roles: ["ciudadano", "ventanilla", "supervisor", "auditor"],
  },
  { match: (p) => p === "/api/integracion/outbox", roles: ["supervisor", "auditor"] },
  { match: (p) => p === "/api/integracion/legado" || p === "/api/integracion/procesar", roles: ["supervisor"] },
  { match: (p) => p === "/api/pagos/dia", roles: ["supervisor", "auditor"] },
  { match: (p) => p === "/api/pagos/fuentes", roles: ["supervisor"] },
  { match: (p) => p === "/api/pagos/ordenes" || p.startsWith("/api/pagos/ordenes/"), roles: ["ciudadano"] },
  // El ciudadano titular (lo valida el handler) y el personal que atiende el trámite.
  { match: (p, m) => p === "/api/pagos/prevalidar" && m === "GET", roles: CUALQUIER_ROL },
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
  { match: (p, m) => /^\/api\/turnos\/[^/]+$/.test(p) && m === "GET", roles: CUALQUIER_ROL },
  { match: (p) => p === "/api/tramites/mis", roles: ["ciudadano"] },
  { match: (p, m) => p === "/api/tramites" && m === "POST", roles: ["ciudadano"] },
  { match: (p, m) => /^\/api\/tramites\/[^/]+$/.test(p) && m === "GET", roles: CUALQUIER_ROL },
  { match: (p) => p.startsWith("/api/auditoria/"), roles: ["auditor", "supervisor"] },
  { match: (p) => p.startsWith("/api/privacidad/solicitudes"), roles: ["auditor"] },
];

export function esRutaApiPublica(pathname: string, method: string): boolean {
  if (method === "GET" && RUTAS_API_GET_PUBLICAS.has(pathname)) return true;
  if (method === "POST" && RUTAS_API_POST_PUBLICAS.has(pathname)) return true;
  return false;
}

export function rolesRequeridosParaApi(pathname: string, method: string): readonly Rol[] | null {
  const regla = REGLAS_API.find((r) => r.match(pathname, method));
  return regla ? regla.roles : null;
}

export function rolesRequeridosParaStaff(pathname: string): readonly Rol[] | null {
  for (const [prefijo, roles] of ROLES_POR_PAGINA_STAFF) {
    if (prefijo === "/staff") {
      if (pathname === "/staff") return roles;
      continue;
    }
    if (pathname === prefijo || pathname.startsWith(`${prefijo}/`)) return roles;
  }
  return null;
}

export function inicioDePersonal(roles: readonly Rol[]): string {
  const rolPersonal = roles.find((r) => ROLES_PERSONAL.has(r));
  return rolPersonal ? INICIO_POR_ROL[rolPersonal] : "/staff/ingresar";
}
