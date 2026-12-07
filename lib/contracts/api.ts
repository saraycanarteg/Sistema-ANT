import { z } from "zod";
import { Cedula, Servicio, type OrdenPago, type Tramite } from "./entidades";
import type { Sede } from "./municipios";
import type { ItemPrevalidacion } from "./prevalidacion";
import type { PuertoIntegracion } from "./puertos";
import type { EstadoTramite } from "./tramite";

// Cuerpos y respuestas de la API que usa el frontend. Cada dueño de ruta respeta estas formas.

// POST /api/auth/otp. Ciudadano: cédula. Personal: usuario y contraseña de demo (MFA).
export const SolicitarOtp = z.union([
  z.object({ cedula: Cedula }),
  z.object({ usuario: z.string().min(1, "Ingresa tu usuario"), clave: z.string().min(1, "Ingresa tu contraseña") }),
]);
export type SolicitarOtp = z.infer<typeof SolicitarOtp>;
export interface OtpEnviado {
  destino: string; // enmascarado, p. ej. "09•••••321"
  expiraEn: string;
}

// POST /api/auth/verify → Sesion (y deja la cookie). identificador = cédula o usuario.
export const VerificarOtp = z.object({
  identificador: z.string().min(1),
  codigo: z.string().regex(/^\d{6}$/, "El código tiene 6 dígitos"),
});
export type VerificarOtp = z.infer<typeof VerificarOtp>;

// GET /api/tramites/:id
export interface CambioEstado {
  estado: EstadoTramite;
  en: string;
  actor: string;
  motivo?: string;
}
export interface TramiteDetalle extends Tramite {
  historial: CambioEstado[];
  turnoId: string | null;
  ordenId: string | null;
  matriculaId: string | null;
}

// POST /api/pagos/ordenes { tramiteId } → OrdenConItems. POST /api/pagos/ordenes/:id/pagar → Recibo
export const CrearOrden = z.object({ tramiteId: z.string() });
export interface OrdenConItems extends OrdenPago {
  items: ItemPrevalidacion[];
}

// GET /api/turnos/sedes?tramiteId= → sedes del municipio y las compartidas por convenio
export interface SedeDisponible extends Sede {
  porConvenio: boolean;
}

// POST /api/turnos/:id/reprogramar
export const Reprogramar = z.object({ slotId: z.string() });

// POST /api/turnos/:id/lista-espera (id = trámite)
export const ListaEspera = z.object({ sedeId: z.string(), fecha: z.string(), servicio: Servicio });
export interface PosicionEspera {
  posicion: number;
}

export type EstadoIntegracion = Awaited<ReturnType<PuertoIntegracion["estado"]>>;

// GET /api/turnos/tablero (público, sin datos personales)
export interface FilaTablero {
  sedeId: string;
  sede: string;
  servicio: Servicio;
  capacidadHoy: number;
  libresHoy: number;
  esperaMin: number;
  proximoLibre: string | null; // HH:mm
}
export interface Tablero {
  filas: FilaTablero[];
  integracion: EstadoIntegracion;
  actualizadoEn: string;
}

// POST /api/privacidad/solicitudes (público)
export const TIPOS_DERECHO = ["acceso", "rectificacion", "eliminacion"] as const;
export const SolicitudDerechos = z.object({
  cedula: Cedula,
  correo: z.email("Correo inválido"),
  tipo: z.enum(TIPOS_DERECHO),
  detalle: z.string().min(10, "Cuéntanos un poco más (mínimo 10 caracteres)"),
});
export type SolicitudDerechos = z.infer<typeof SolicitudDerechos>;
export interface SolicitudRegistrada {
  id: string;
  venceEn: string; // 10 días
}
