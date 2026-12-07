export const ESTADOS = [
  "iniciado",
  "prevalidacion_pendiente",
  "bloqueado",
  "prevalidado",
  "pagado",
  "turno_reservado",
  "rtv_en_curso",
  "rtv_condicionada",
  "rtv_aprobada",
  "rtv_rechazada",
  "cierre_solicitado",
  "matriculado",
  "anulado",
] as const;
export type EstadoTramite = (typeof ESTADOS)[number];

// Solo Pablo implementa tramites.setEstado; el comentario indica quién llama cada transición.
export const TRANSICIONES: Record<EstadoTramite, readonly EstadoTramite[]> = {
  iniciado: ["prevalidado", "prevalidacion_pendiente", "bloqueado"], // Alexander T.
  prevalidacion_pendiente: ["prevalidado", "bloqueado"], // Alexander T. (reintento)
  bloqueado: ["iniciado"], // Pablo (regularizado)
  prevalidado: ["pagado"], // Alexander T.
  pagado: ["turno_reservado"], // Alexander
  turno_reservado: ["pagado", "rtv_en_curso", "cierre_solicitado"], // cancelar | check-in RTV (Carlos) | ventanilla, solo exentos (Pablo)
  rtv_en_curso: ["rtv_aprobada", "rtv_condicionada", "rtv_rechazada"], // Carlos
  rtv_condicionada: ["rtv_en_curso"], // Carlos: re-revisión, 1 vez, sin pago
  rtv_aprobada: ["cierre_solicitado"], // Pablo (ventanilla)
  rtv_rechazada: [],
  cierre_solicitado: ["matriculado"], // Pablo, solo con acuse del registro
  matriculado: ["anulado"], // Pablo, con excepción aprobada por 2 personas
  anulado: [],
};

export const puedeTransicionar = (de: EstadoTramite, a: EstadoTramite) =>
  TRANSICIONES[de].includes(a);
