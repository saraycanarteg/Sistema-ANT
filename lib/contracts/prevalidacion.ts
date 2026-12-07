// "Sin respuesta" es un estado propio: nunca cuenta como "sin deuda".
export type EstadoFuente = "ok" | "pendiente" | "sin_respuesta";
export type Fuente = "SRI" | "ANT" | "MUNICIPIO" | "PREFECTURA" | "CRTV";

export type ConceptoPrevalidacion =
  | "impuesto"
  | "sppat"
  | "tasa_municipal"
  | "tasa_prefectura"
  | "tasa_rtv"
  | "multa"
  | "bloqueo"
  | "rtv_vigente";

export interface ItemPrevalidacion {
  concepto: ConceptoPrevalidacion;
  fuente: Fuente;
  estado: EstadoFuente; // pendiente = se paga en la orden; en un bloqueo, detiene el trámite
  valorUsd: number;
  detalle: string;
  entidad: string; // quién lo resuelve, p. ej. "AMT Quito" o "ANT"
  siguientePaso?: string; // obligatorio en bloqueos y en sin_respuesta
}

export interface Prevalidacion {
  tramiteId: string;
  items: ItemPrevalidacion[];
  totalUsd: number;
  hayBloqueo: boolean;
  haySinRespuesta: boolean;
  requiereRtv: boolean; // false para exentos: su turno es de ventanilla
  consultadoEn: string;
}

export type SituacionCalendario = "en_mes" | "adelantado" | "atrasado";

export interface Calendario {
  placa: string;
  mesAsignado: number; // 2 = febrero (placa 1) … 11 = noviembre (placa 0)
  situacion: SituacionCalendario;
  multaRezagoUsd: number;
  prorrogaHasta?: string;
}
