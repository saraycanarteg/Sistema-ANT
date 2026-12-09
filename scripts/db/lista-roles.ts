import { ESQUEMAS_DE, SERVICIOS } from "../../lib/servicios/mapa";

// Roles de la app y sus esquemas (los crea scripts/db/roles.ts y los prueba verificar-roles.ts).
export const ESQUEMAS = [...new Set(Object.values(ESQUEMAS_DE).flat())];

export const ROLES: { rol: string; variable: string; esquemas: readonly string[] }[] = [
  { rol: "ant_app", variable: "DB_PASSWORD_APP", esquemas: ESQUEMAS },
  ...SERVICIOS.map((s) => ({ rol: `svc_${s}`, variable: `DB_PASSWORD_${s.toUpperCase()}`, esquemas: ESQUEMAS_DE[s] })),
];
