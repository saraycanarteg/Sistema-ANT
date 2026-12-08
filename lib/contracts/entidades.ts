import { z } from "zod";
import { ESTADOS } from "./tramite";

export const ROLES = ["ciudadano", "rtv", "ventanilla", "supervisor", "auditor"] as const;
export const Rol = z.enum(ROLES);
export type Rol = z.infer<typeof Rol>;

export const Placa = z.string().regex(/^[A-Z]{3}-\d{3,4}$/, "Placa inválida (formato ABC-1234)");
export const Cedula = z.string().regex(/^\d{10}$/, "Cédula inválida");
// Cédula (10 dígitos) o RUC (13 dígitos), para propietarios que son empresas.
export const Identificacion = z.string().regex(/^\d{10}(\d{3})?$/, "Identificación inválida");

export const TIPOS_TRAMITE = ["renovacion", "compra_venta", "vehiculo_nuevo"] as const;
export const TipoTramite = z.enum(TIPOS_TRAMITE);
export type TipoTramite = z.infer<typeof TipoTramite>;

export const SERVICIOS = ["rtv", "ventanilla"] as const;
export const Servicio = z.enum(SERVICIOS);
export type Servicio = z.infer<typeof Servicio>;

export const MunicipioId = z.enum(["quito", "guayaquil", "cuenca"]);
export type MunicipioId = z.infer<typeof MunicipioId>;

export const Sesion = z.object({
  usuarioId: z.string(),
  cedula: Cedula,
  nombre: z.string(),
  roles: z.array(Rol),
  mfa: z.boolean(),
  expiraEn: z.string(),
  // true si identidad no respondió y la sesión se validó solo con el JWT firmado:
  // trae usuario, roles y MFA, pero cédula y nombre llegan vacíos.
  degradada: z.boolean().optional(),
});
export type Sesion = z.infer<typeof Sesion>;

export const Usuario = z.object({
  id: z.string(),
  cedula: Cedula,
  nombre: z.string(),
  roles: z.array(Rol),
  usuario: z.string().nullable(), // solo personal: nombre de acceso
  sedeId: z.string().nullable(),
  mfa: z.boolean(),
});
export type Usuario = z.infer<typeof Usuario>;

export const Vehiculo = z.object({
  placa: Placa,
  vin: z.string().length(17),
  municipioId: MunicipioId,
  propietarioId: Identificacion,
  representanteCedula: Cedula.nullable(),
  anio: z.number().int(),
  exento: z.boolean(),
  convenioMunicipioId: MunicipioId.nullable(),
});
export type Vehiculo = z.infer<typeof Vehiculo>;

export const Tramite = z.object({
  id: z.string(),
  placa: Placa,
  tipo: TipoTramite,
  cedulaSolicitante: Cedula,
  municipioId: MunicipioId,
  estado: z.enum(ESTADOS),
  creadoEn: z.string(),
  actualizadoEn: z.string(),
});
export type Tramite = z.infer<typeof Tramite>;

export const CrearTramite = z
  .object({ placa: Placa.optional(), vin: z.string().length(17).optional(), tipo: TipoTramite })
  .refine((d) => d.placa || d.vin, "Indica la placa o el VIN");
export type CrearTramite = z.infer<typeof CrearTramite>;

export const OrdenPago = z.object({
  id: z.string(),
  tramiteId: z.string(),
  totalUsd: z.number(),
  hash: z.string(), // SHA-256 del contenido de la orden
  estado: z.enum(["pendiente", "pagada"]),
  creadaEn: z.string(),
});
export type OrdenPago = z.infer<typeof OrdenPago>;

export const Recibo = z.object({
  id: z.string(),
  ordenId: z.string(),
  tramiteId: z.string(),
  totalUsd: z.number(),
  pagadoEn: z.string(),
});
export type Recibo = z.infer<typeof Recibo>;

export const Slot = z.object({
  id: z.string(),
  sedeId: z.string(),
  servicio: Servicio,
  fecha: z.string(), // YYYY-MM-DD
  hora: z.string(), // HH:mm
  capacidad: z.number().int(),
  ocupados: z.number().int(),
});
export type Slot = z.infer<typeof Slot>;

export const Turno = z.object({
  id: z.string(),
  tramiteId: z.string(),
  sedeId: z.string(),
  servicio: Servicio,
  fecha: z.string(),
  hora: z.string(),
  estado: z.enum(["vigente", "cancelado", "consumido"]),
  reprogramaciones: z.number().int(),
});
export type Turno = z.infer<typeof Turno>;

export const TurnoConQR = Turno.extend({ qr: z.string() }); // QR: solo id y expiración, firmado
export type TurnoConQR = z.infer<typeof TurnoConQR>;

export const ReservarTurno = z.object({ tramiteId: z.string(), slotId: z.string() });
export type ReservarTurno = z.infer<typeof ReservarTurno>;

export const ResultadoRTV = z.object({
  turnoId: z.string(),
  tramiteId: z.string(),
  resultado: z.enum(["aprobada", "condicionada", "rechazada"]),
  defectos: z.array(z.string()),
  operadorId: z.string(), // Pablo lo usa para la segregación de funciones
  reRevision: z.boolean(),
  en: z.string(),
});
export type ResultadoRTV = z.infer<typeof ResultadoRTV>;

export const Matricula = z.object({
  id: z.string(),
  numero: z.string(),
  placa: Placa,
  tramiteId: z.string(),
  anio: z.number().int(),
  vigenteHasta: z.string(),
  emitidaEn: z.string(),
  estado: z.enum(["vigente", "anulada"]),
});
export type Matricula = z.infer<typeof Matricula>;

export const TIPOS_EXCEPCION = ["anulacion_matricula", "reapertura_cupos", "atencion_fuera_horario"] as const;
export const TipoExcepcion = z.enum(TIPOS_EXCEPCION);
export type TipoExcepcion = z.infer<typeof TipoExcepcion>;

export const Excepcion = z.object({
  id: z.string(),
  tipo: TipoExcepcion,
  tramiteId: z.string().nullable(),
  motivo: z.string().min(10),
  solicitanteId: z.string(),
  aprobadores: z.array(z.string()), // 2 supervisores distintos del solicitante
  estado: z.enum(["pendiente", "aprobada", "rechazada", "vencida"]),
  venceEn: z.string(), // 24 horas
});
export type Excepcion = z.infer<typeof Excepcion>;

export const EventoAuditoria = z.object({
  seq: z.number().int(),
  tramiteId: z.string().nullable(),
  tipo: z.string(),
  actor: z.string(),
  datos: z.record(z.string(), z.unknown()), // sin datos personales en claro
  prevHash: z.string(),
  hash: z.string(),
  en: z.string(),
});
export type EventoAuditoria = z.infer<typeof EventoAuditoria>;

export const Alerta = z.object({
  id: z.string(),
  regla: z.string(),
  accion: z.string(),
  detalle: z.string(),
  en: z.string(),
  revisada: z.boolean(),
});
export type Alerta = z.infer<typeof Alerta>;

// Forma común de todos los listarDelDia, para que la conciliación cruce sin adaptar nada.
export const FilaDia = z.object({
  tramiteId: z.string(),
  turnoId: z.string().optional(),
  sedeId: z.string().optional(),
  en: z.string(),
  estado: z.string(),
});
export type FilaDia = z.infer<typeof FilaDia>;
