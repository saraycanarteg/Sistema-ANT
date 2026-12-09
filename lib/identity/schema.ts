import { boolean, index, integer, pgSchema, text, timestamp } from "drizzle-orm/pg-core";

export const identidadSchema = pgSchema("identidad");

export const usuarios = identidadSchema.table("usuarios", {
  id: text("id").primaryKey(),
  cedula: text("cedula").notNull().unique(),
  nombre: text("nombre").notNull(),
  roles: text("roles").array().notNull(),
  usuario: text("usuario").unique(),
  claveHash: text("clave_hash"),
  // Contacto para enviar el OTP (lib/identity/canal-otp.ts). Ficticio en el seed.
  correo: text("correo"),
  telefono: text("telefono"),
  sedeId: text("sede_id"),
  mfa: boolean("mfa").notNull().default(false),
  activo: boolean("activo").notNull().default(true),
  intentosClaveFallidos: integer("intentos_clave_fallidos").notNull().default(0),
  bloqueadoHasta: timestamp("bloqueado_hasta", { withTimezone: true }),
  // Clave sembrada o reactivada: el personal debe cambiarla antes de operar (fuera de demo).
  debeCambiarClave: boolean("debe_cambiar_clave").notNull().default(false),
  claveActualizadaEn: timestamp("clave_actualizada_en", { withTimezone: true }),
  creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
});

export const otps = identidadSchema.table(
  "otps",
  {
    id: text("id").primaryKey(),
    usuarioId: text("usuario_id")
      .notNull()
      .references(() => usuarios.id, { onDelete: "cascade" }),
    codigoHash: text("codigo_hash").notNull(),
    flujo: text("flujo").notNull(),
    intentos: integer("intentos").notNull().default(0),
    maxIntentos: integer("max_intentos").notNull().default(3),
    expiraEn: timestamp("expira_en", { withTimezone: true }).notNull(),
    consumidoEn: timestamp("consumido_en", { withTimezone: true }),
    creadoEn: timestamp("creado_en", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("otps_usuario_idx").on(table.usuarioId)],
);

export const sesiones = identidadSchema.table(
  "sesiones",
  {
    id: text("id").primaryKey(),
    usuarioId: text("usuario_id")
      .notNull()
      .references(() => usuarios.id, { onDelete: "cascade" }),
    mfa: boolean("mfa").notNull().default(false),
    ip: text("ip").notNull(),
    expiraEn: timestamp("expira_en", { withTimezone: true }).notNull(),
    revocadaEn: timestamp("revocada_en", { withTimezone: true }),
    creadaEn: timestamp("creada_en", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("sesiones_usuario_idx").on(table.usuarioId)],
);

export const excepcionesTabla = identidadSchema.table(
  "excepciones",
  {
    id: text("id").primaryKey(),
    tipo: text("tipo").notNull(),
    tramiteId: text("tramite_id"),
    motivo: text("motivo").notNull(),
    solicitanteId: text("solicitante_id")
      .notNull()
      .references(() => usuarios.id),
    aprobadores: text("aprobadores").array().notNull().default([]),
    estado: text("estado").notNull().default("pendiente"),
    creadaEn: timestamp("creada_en", { withTimezone: true }).notNull(),
    venceEn: timestamp("vence_en", { withTimezone: true }).notNull(),
    revisadaPor: text("revisada_por").references(() => usuarios.id),
    revisadaEn: timestamp("revisada_en", { withTimezone: true }),
    observacionAuditoria: text("observacion_auditoria"),
  },
  (table) => [
    index("excepciones_tramite_idx").on(table.tramiteId),
    index("excepciones_estado_idx").on(table.estado),
  ],
);
