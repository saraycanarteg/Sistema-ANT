import { decodeJwt } from "jose";
import { ErrorDominio, type Rol, type Sesion } from "@/lib/contracts";
import { extraerCookieDeRequest, SESSION_COOKIE_NAME, verificarSesionToken } from "./jwt";
import { exigirClaveVigente, exigirRoles } from "./service";

// Respaldo de requireSession cuando el servicio de identidad no responde: los demás
// servicios validan solo el JWT (firma, vencimiento, roles y MFA) y siguen atendiendo.
// Lo que no se puede saber sin identidad: si la sesión se cerró antes de vencer (como
// máximo SESSION_TTL_SECONDS) y la cédula y el nombre, que llegan vacíos. Por eso lo que
// compara la cédula (titularidad, pagos) se niega en vez de dejar pasar.
export async function sesionPorToken(req: Request, rolesRequeridos?: Rol[]): Promise<Sesion> {
  const token = extraerCookieDeRequest(req, SESSION_COOKIE_NAME);
  const payload = await verificarSesionToken(token);
  if (!token || !payload) {
    throw new ErrorDominio("NO_AUTENTICADO", "Debes iniciar sesión para continuar");
  }
  exigirClaveVigente(payload.cambioClave === true, rolesRequeridos);
  exigirRoles(payload.roles, payload.mfa, rolesRequeridos);

  const { exp } = decodeJwt(token);
  return {
    usuarioId: payload.sub,
    cedula: "",
    nombre: "",
    roles: payload.roles,
    mfa: payload.mfa,
    expiraEn: new Date((exp ?? 0) * 1000).toISOString(),
    degradada: true,
  };
}
