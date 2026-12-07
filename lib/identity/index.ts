import { CIUDADANOS, PERSONAL } from "@/lib/contracts/seed";
import type { PuertoIdentity, Sesion } from "@/lib/contracts";

// STUB de Fase 0 (dueño: Carlos): siempre hay sesión. Si se piden roles, devuelve un
// usuario de personal con el primero de ellos; si no, a la ciudadana Ana Demo.
export const identity: PuertoIdentity = {
  async requireSession(_req, roles) {
    const usuario =
      roles?.length && !roles.includes("ciudadano")
        ? (PERSONAL.find((p) => p.roles.includes(roles[0])) ?? PERSONAL[0])
        : CIUDADANOS[0];
    const sesion: Sesion = {
      usuarioId: usuario.id,
      cedula: usuario.cedula,
      nombre: usuario.nombre,
      roles: usuario.roles,
      mfa: usuario.mfa,
      expiraEn: new Date(Date.now() + 30 * 60_000).toISOString(),
    };
    return sesion;
  },
};
