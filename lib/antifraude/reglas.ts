import type { AccionVigilada } from "@/lib/contracts";

// Umbrales del plan: más de 5 por IP o dispositivo en 1 minuto, o más de 3 por cédula en
// 10 minutos → alerta y bloqueo del intento. Se cuentan por acción (reservas con reservas,
// pagos con pagos…). La regla por cédula sobre "pago" cubre los pagos repetidos.

export type Dimension = "ip" | "dispositivo" | "cedula";

export interface Regla {
  id: string;
  dimension: Dimension;
  maximo: number; // se permiten hasta `maximo`; el siguiente se bloquea
  ventanaMs: number;
  descripcion: string; // sin datos personales
}

export const REGLAS: Regla[] = [
  { id: "rafaga_ip", dimension: "ip", maximo: 5, ventanaMs: 60_000, descripcion: "más de 5 intentos en 1 minuto desde la misma IP" },
  { id: "rafaga_dispositivo", dimension: "dispositivo", maximo: 5, ventanaMs: 60_000, descripcion: "más de 5 intentos en 1 minuto desde el mismo dispositivo" },
  { id: "repeticion_cedula", dimension: "cedula", maximo: 3, ventanaMs: 10 * 60_000, descripcion: "más de 3 intentos en 10 minutos con la misma cédula" },
];

export const NOMBRE_ACCION: Record<AccionVigilada, string> = {
  otp: "solicitudes de OTP",
  verificacion_otp: "verificaciones de OTP",
  reserva: "reservas",
  pago: "pagos",
  consulta_historica: "consultas históricas",
  solicitud_privacidad: "solicitudes de derechos LOPDP",
};
