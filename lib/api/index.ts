import type {
  Calendario,
  CrearTramite,
  EstadoIntegracion,
  Matricula,
  OrdenConItems,
  OtpEnviado,
  PosicionEspera,
  Prevalidacion,
  Recibo,
  SedeDisponible,
  Servicio,
  Sesion,
  Slot,
  SolicitarOtp,
  SolicitudDerechos,
  SolicitudRegistrada,
  Tablero,
  Tramite,
  TramiteDetalle,
  Turno,
  TurnoConQR,
  Vehiculo,
  VerificarOtp,
} from "@/lib/contracts";
import { pedir } from "./cliente";

export { ErrorApi, aErrorApi, usarMocks } from "./cliente";

const q = (params: Record<string, string>) => `?${new URLSearchParams(params)}`;

// Una función por endpoint del plan. Las páginas solo llaman a estas.
export const api = {
  auth: {
    solicitarOtp: (c: SolicitarOtp) => pedir<OtpEnviado>("POST", "/api/auth/otp", c),
    verificar: (c: VerificarOtp) => pedir<Sesion>("POST", "/api/auth/verify", c),
    yo: () => pedir<Sesion>("GET", "/api/auth/me"),
    salir: () => pedir<{ ok: true }>("POST", "/api/auth/logout"),
    // Personal con clave sembrada: la cambia y recibe una sesión nueva (cierra las demás).
    cambiarClave: (c: { claveActual: string; claveNueva: string }) => pedir<Sesion>("POST", "/api/auth/clave", c),
    // Renueva el token en la segunda mitad de su vida; antes devuelve la misma sesión.
    renovar: () => pedir<Sesion>("POST", "/api/auth/renovar"),
  },
  tramites: {
    crear: (c: CrearTramite) => pedir<Tramite>("POST", "/api/tramites", c),
    mis: () => pedir<Tramite[]>("GET", "/api/tramites/mis"),
    get: (id: string) => pedir<TramiteDetalle>("GET", `/api/tramites/${id}`),
  },
  pagos: {
    prevalidar: (tramiteId: string) => pedir<Prevalidacion>("GET", `/api/pagos/prevalidar${q({ tramiteId })}`),
    calendario: (placa: string) => pedir<Calendario>("GET", `/api/pagos/calendario${q({ placa })}`),
    crearOrden: (tramiteId: string) => pedir<OrdenConItems>("POST", "/api/pagos/ordenes", { tramiteId }),
    pagar: (ordenId: string) => pedir<Recibo>("POST", `/api/pagos/ordenes/${ordenId}/pagar`),
  },
  turnos: {
    sedes: (tramiteId: string) => pedir<SedeDisponible[]>("GET", `/api/turnos/sedes${q({ tramiteId })}`),
    slots: (sedeId: string, fecha: string, servicio: Servicio) =>
      pedir<Slot[]>("GET", `/api/turnos/slots${q({ sedeId, fecha, servicio })}`),
    reservar: (tramiteId: string, slotId: string) => pedir<TurnoConQR>("POST", "/api/turnos", { tramiteId, slotId }),
    get: (id: string) => pedir<TurnoConQR>("GET", `/api/turnos/${id}`),
    reprogramar: (id: string, slotId: string) =>
      pedir<TurnoConQR>("POST", `/api/turnos/${id}/reprogramar`, { slotId }),
    cancelar: (id: string) => pedir<Turno>("POST", `/api/turnos/${id}/cancelar`),
    listaEspera: (tramiteId: string, sedeId: string, fecha: string, servicio: Servicio) =>
      pedir<PosicionEspera>("POST", `/api/turnos/${tramiteId}/lista-espera`, { sedeId, fecha, servicio }),
    tablero: () => pedir<Tablero>("GET", "/api/turnos/tablero"),
  },
  registro: {
    // Ventanilla: los exentos de RTV envían también el token QR del turno de ventanilla.
    cerrar: (tramiteId: string, token?: string) =>
      pedir<Matricula>("POST", "/api/registro/cierre", token ? { tramiteId, token } : { tramiteId }),
    // Acepta el id de la matrícula o el del trámite.
    documento: (id: string) =>
      pedir<{ matricula: Matricula; vehiculo: Vehiculo | null; tramite: Tramite | null }>(
        "GET",
        `/api/registro/documento/${encodeURIComponent(id)}`,
      ),
    historico: (placa: string) =>
      pedir<{ items: Matricula[] }>("GET", `/api/registro/historico/${encodeURIComponent(placa)}`),
    // Solo supervisor con MFA y con la excepción anulacion_matricula aprobada por dos personas.
    anular: (tramiteId: string, motivo: string) =>
      pedir<Matricula>("POST", "/api/registro/anulacion", { tramiteId, motivo }),
  },
  integracion: {
    estado: () => pedir<EstadoIntegracion>("GET", "/api/integracion/estado"),
    legado: (caido: boolean) => pedir<EstadoIntegracion>("POST", "/api/integracion/legado", { caido }),
  },
  privacidad: {
    solicitar: (c: SolicitudDerechos) => pedir<SolicitudRegistrada>("POST", "/api/privacidad/solicitudes", c),
  },
};
