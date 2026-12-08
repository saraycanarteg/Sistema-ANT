// Qué servicio aloja cada módulo. Un servicio = un contenedor con la misma imagen y
// SERVICIO=<nombre>; el gateway (infra/gateway/nginx.conf) reparte /api/<módulo>/* igual.
// Sin SERVICIO (pnpm dev) todo corre en un solo proceso, como antes.

export const SERVICIOS = ["identidad", "rtv", "turnos", "pagos", "tramites", "auditoria"] as const;
export type NombreServicio = (typeof SERVICIOS)[number];

export const SERVICIO_DE = {
  identity: "identidad",
  excepciones: "identidad",
  rtv: "rtv",
  turnos: "turnos",
  pagos: "pagos",
  tramites: "tramites",
  registro: "tramites",
  integracion: "tramites",
  audit: "auditoria",
  antifraude: "auditoria",
} as const satisfies Record<string, NombreServicio>;
export type Modulo = keyof typeof SERVICIO_DE;

export const esModulo = (m: string): m is Modulo => Object.hasOwn(SERVICIO_DE, m);

/** Esquemas de la base de cada servicio: su rol (svc_<servicio>) solo puede tocar estos. */
export const ESQUEMAS_DE: Record<NombreServicio, readonly string[]> = {
  identidad: ["identidad"],
  rtv: ["rtv"],
  turnos: ["turnos"],
  pagos: ["pagos"],
  tramites: ["tramites", "registro", "integracion"],
  auditoria: ["auditoria"],
};

/** Nombre para mensajes: "El servicio de pagos no está disponible". */
export const ETIQUETA_SERVICIO: Record<NombreServicio, string> = {
  identidad: "identidad",
  rtv: "revisión técnica",
  turnos: "turnos",
  pagos: "pagos",
  tramites: "trámites",
  auditoria: "auditoría",
};

/** Servicio de este proceso: null en el monolito; "web" sirve solo las páginas. */
export const servicioActual = () => process.env.SERVICIO?.trim() || null;

export const esLocal = (m: Modulo) => {
  const actual = servicioActual();
  return actual === null || actual === SERVICIO_DE[m];
};

/** URL interna de un servicio. Por defecto, su nombre en la red de docker compose. */
export const urlDe = (s: NombreServicio) =>
  process.env[`SERVICIO_URL_${s.toUpperCase()}`] ?? `http://${s}:3000`;
