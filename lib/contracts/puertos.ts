import type {
  Excepcion,
  FilaDia,
  ResultadoRTV,
  Rol,
  Servicio,
  Sesion,
  TipoExcepcion,
  TipoTramite,
  Tramite,
  Vehiculo,
} from "./entidades";
import type { Calendario, Prevalidacion } from "./prevalidacion";
import type { EstadoTramite } from "./tramite";

// Cada puerto vive en lib/<módulo>/index.ts. Un módulo usa a otro solo por aquí.

export interface PuertoAudit {
  // datos: sin cédula ni placa en claro. datosPersonales: van cifrados a la bóveda.
  emit(e: {
    tramiteId?: string;
    tipo: string;
    actor: string;
    datos?: Record<string, unknown>;
    datosPersonales?: Record<string, unknown>;
  }): Promise<void>;
}

// verificacion_otp: POST /api/auth/verify (adivinar el código). solicitud_privacidad: el
// formulario público POST /api/privacidad/solicitudes (plan de seguridad P1.3).
export type AccionVigilada =
  | "otp"
  | "verificacion_otp"
  | "reserva"
  | "pago"
  | "consulta_historica"
  | "solicitud_privacidad";

export interface PuertoAntifraude {
  evaluar(i: {
    accion: AccionVigilada;
    ip: string;
    deviceId?: string;
    cedula?: string;
  }): Promise<{ permitido: boolean; alertaId?: string }>;
}

export interface PuertoIdentity {
  // Lanza ErrorDominio NO_AUTENTICADO o ACCESO_DENEGADO.
  requireSession(req: Request, roles?: Rol[]): Promise<Sesion>;
}

export interface PuertoExcepciones {
  crear(i: {
    tipo: TipoExcepcion;
    tramiteId?: string;
    motivo: string;
    solicitanteId: string;
  }): Promise<Excepcion>;
  estaAprobada(id: string, tipo: TipoExcepcion): Promise<boolean>;
}

export interface PuertoRtv {
  resultadoDe(tramiteId: string): Promise<ResultadoRTV | null>;
  listarDelDia(fecha: string): Promise<FilaDia[]>;
}

export interface PuertoTramites {
  crear(i: { placa: string; tipo: TipoTramite; cedulaSolicitante: string }): Promise<Tramite>;
  get(id: string): Promise<Tramite | null>;
  // Lanza TRANSICION_INVALIDA si la transición no está en TRANSICIONES.
  setEstado(id: string, estado: EstadoTramite, actor: string, motivo?: string): Promise<Tramite>;
}

export type RelacionTitular = "propietario" | "representante" | "convenio";

export interface PuertoRegistro {
  validarTitularidad(
    placa: string,
    cedula: string,
  ): Promise<{ ok: boolean; relacion: RelacionTitular | null }>;
  vehiculo(placa: string): Promise<Vehiculo | null>;
  listarDelDia(fecha: string): Promise<FilaDia[]>;
}

export interface PuertoIntegracion {
  estado(): Promise<{ legado: "arriba" | "caido"; modo: "legado" | "directo"; pendientes: number }>;
}

export interface PuertoPagos {
  prevalidar(tramiteId: string): Promise<Prevalidacion>;
  estaPagado(tramiteId: string): Promise<boolean>;
  calendario(placa: string): Promise<Calendario>;
  listarDelDia(fecha: string): Promise<FilaDia[]>;
}

export interface PuertoTurnos {
  // Lanza TOKEN_INVALIDO_O_CONSUMIDO en el segundo uso.
  consumirQR(
    token: string,
    placa: string,
    etapa: Servicio,
    operadorId: string,
  ): Promise<{ turnoId: string; tramiteId: string }>;
  listarDelDia(fecha: string): Promise<FilaDia[]>;
  // Id del turno más reciente del trámite (vigente o ya usado), o null si nunca reservó.
  turnoDe(tramiteId: string): Promise<string | null>;
}
