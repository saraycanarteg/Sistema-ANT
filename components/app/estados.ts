import type { CodigoError, ConceptoPrevalidacion, EstadoTramite, SituacionCalendario } from "@/lib/contracts";

export type { EstadoTramite };
export type TonoEstado = "info" | "exito" | "aviso" | "error" | "neutro";

/**
 * Cómo se muestra cada estado del trámite. El backend es la fuente de verdad (lib/contracts/tramite.ts):
 * aquí solo hay etiquetas, colores, quién tiene la pelota y qué sigue (heurística 1 de Nielsen).
 */
export const ESTADO_INFO: Record<
  EstadoTramite,
  { etiqueta: string; tono: TonoEstado; ayuda: string; responsable: string }
> = {
  iniciado: { etiqueta: "Iniciado", tono: "neutro", ayuda: "Falta consultar lo que debes en cada entidad.", responsable: "Tú" },
  prevalidacion_pendiente: { etiqueta: "Esperando a una entidad", tono: "aviso", ayuda: "Una entidad no respondió. Volvemos a consultar solos.", responsable: "Entidad que no respondió" },
  bloqueado: { etiqueta: "Bloqueado", tono: "error", ayuda: "Hay un bloqueo que se levanta en la entidad indicada.", responsable: "Entidad del bloqueo" },
  prevalidado: { etiqueta: "Listo para pagar", tono: "info", ayuda: "Ya sabes cuánto pagar: una sola orden para todo.", responsable: "Tú" },
  pagado: { etiqueta: "Pagado", tono: "info", ayuda: "Pago verificado. Reserva tu turno.", responsable: "Tú" },
  turno_reservado: { etiqueta: "Turno reservado", tono: "info", ayuda: "Acude a la sede el día y la hora del turno con tu código QR.", responsable: "Tú" },
  rtv_en_curso: { etiqueta: "En revisión técnica", tono: "info", ayuda: "Tu vehículo está en la revisión técnica.", responsable: "Centro de RTV" },
  rtv_condicionada: { etiqueta: "RTV condicionada", tono: "aviso", ayuda: "Corrige los defectos y vuelve a la re-revisión, sin pagar de nuevo.", responsable: "Tú" },
  rtv_aprobada: { etiqueta: "RTV aprobada", tono: "exito", ayuda: "Pasa a ventanilla para el cierre.", responsable: "Ventanilla" },
  rtv_rechazada: { etiqueta: "RTV rechazada", tono: "error", ayuda: "El vehículo no aprobó la revisión técnica.", responsable: "Tú" },
  cierre_solicitado: { etiqueta: "Registrando matrícula", tono: "info", ayuda: "Estamos inscribiendo tu matrícula en el registro nacional.", responsable: "ANT" },
  matriculado: { etiqueta: "Matriculado", tono: "exito", ayuda: "Tu matrícula está vigente.", responsable: "—" },
  anulado: { etiqueta: "Anulado", tono: "neutro", ayuda: "La matrícula fue anulada con la aprobación de dos supervisores.", responsable: "—" },
};

/** Pasos que ve el ciudadano. El índice es el paso en curso; 5 = todo completo. */
export const PASOS = ["Consulta", "Pago", "Turno", "Revisión técnica", "Matrícula"] as const;

export function pasoActual(estado: EstadoTramite): number {
  switch (estado) {
    case "iniciado":
    case "prevalidacion_pendiente":
    case "bloqueado":
      return 0;
    case "prevalidado":
      return 1;
    case "pagado":
      return 2;
    case "turno_reservado":
    case "rtv_en_curso":
    case "rtv_condicionada":
    case "rtv_rechazada":
      return 3;
    case "rtv_aprobada":
    case "cierre_solicitado":
      return 4;
    case "matriculado":
    case "anulado":
      return 5;
  }
}

export const ESTADOS_DETENIDOS: EstadoTramite[] = ["bloqueado", "rtv_rechazada", "anulado"];

/** Siguiente acción del ciudadano según el estado (ruta relativa al trámite). */
export function siguienteAccion(estado: EstadoTramite, id: string, turnoId: string | null) {
  switch (estado) {
    case "iniciado":
    case "prevalidacion_pendiente":
    case "bloqueado":
      return { etiqueta: "Ver lo que debo", href: `/tramite/${id}` };
    case "prevalidado":
      return { etiqueta: "Pagar orden", href: `/tramite/${id}/pago` };
    case "pagado":
      return { etiqueta: "Reservar turno", href: `/tramite/${id}/turno` };
    case "turno_reservado":
      return turnoId ? { etiqueta: "Ver mi turno", href: `/turno/${turnoId}` } : null;
    default:
      return null;
  }
}

/** Título del aviso por código de error; el detalle es el mensaje del servidor. */
export const TITULO_ERROR: Record<CodigoError, string> = {
  VALIDACION_INVALIDA: "Revisa los datos ingresados",
  NO_AUTENTICADO: "Tu sesión terminó",
  OTP_INVALIDO: "El código no es correcto o ya venció",
  ACCESO_DENEGADO: "No tienes permiso para ver esto",
  NO_TITULAR: "No eres titular de este vehículo",
  RECURSO_NO_ENCONTRADO: "No encontramos lo que buscas",
  TRANSICION_INVALIDA: "Este paso no corresponde al estado del trámite",
  BLOQUEO_VIGENTE: "El vehículo tiene un bloqueo vigente",
  PREVALIDACION_PENDIENTE: "Aún esperamos la respuesta de una entidad",
  PAGO_NO_VERIFICADO: "Primero debes pagar la orden",
  CUPO_AGOTADO: "Ese horario se acaba de llenar",
  TURNO_DUPLICADO: "Este trámite ya tiene un turno",
  REPROGRAMACIONES_AGOTADAS: "Ya usaste tus reprogramaciones gratuitas",
  TOKEN_INVALIDO_O_CONSUMIDO: "El código QR no es válido o ya se usó",
  SEGREGACION_FUNCIONES_VIOLADA: "Quien hizo la RTV no puede cerrar este trámite",
  AUTOAPROBACION_PROHIBIDA: "No puedes aprobar tu propia solicitud",
  LIMITE_TASA_EXCEDIDO: "Demasiados intentos",
  ERROR_INTERNO: "Algo falló de nuestro lado",
  FUENTE_SIN_RESPUESTA: "Una entidad no respondió a tiempo",
  SUIT_NO_DISPONIBLE: "El registro nacional no está disponible",
  SERVICIO_NO_DISPONIBLE: "Esta parte del sistema no responde por ahora",
};

export const CONCEPTO: Record<ConceptoPrevalidacion, string> = {
  impuesto: "Impuesto vehicular",
  sppat: "SPPAT",
  tasa_municipal: "Tasa municipal",
  tasa_prefectura: "Tasa de la Prefectura",
  tasa_rtv: "Tasa de revisión técnica",
  multa: "Multa",
  bloqueo: "Bloqueos",
  rtv_vigente: "Revisión técnica",
};

export const SITUACION: Record<SituacionCalendario, { etiqueta: string; tono: TonoEstado }> = {
  en_mes: { etiqueta: "Estás en tu mes", tono: "exito" },
  adelantado: { etiqueta: "Puedes adelantarte", tono: "info" },
  atrasado: { etiqueta: "Estás atrasado", tono: "aviso" },
};

export const MESES = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

export const usd = (n: number) => n.toLocaleString("es-EC", { style: "currency", currency: "USD" });
