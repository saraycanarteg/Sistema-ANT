import { boolean, index, integer, pgSchema, text, timestamp } from "drizzle-orm/pg-core";

export const identidadSchema = pgSchema("identidad");

export const usuarios = identidadSchema.table("usuarios", {
  id: text("id").primaryKey(),
  cedula: text("cedula").notNull().unique(),
  nombre: text("nombre").notNull(),
  roles: text("roles").array().notNull(),
  usuario: text("usuario").unique(),
  claveHash: text("clave_hash"),
  sedeId: text("sede_id"),
  mfa: boolean("mfa").notNull().default(false),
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
