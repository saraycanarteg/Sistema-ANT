import { sql } from "drizzle-orm";
import { index, integer, pgSchema, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

// Esquema propio del módulo (dueño: Pablo). Solo este módulo lee y escribe aquí.
export const integracionSchema = pgSchema("integracion");

export const matriculas = integracionSchema.table(
  "matriculas",
  {
    id: text("id").primaryKey(),
    numero: text("numero").notNull().unique(),
    placa: text("placa").notNull(),
    tramiteId: text("tramite_id").notNull(),
    anio: integer("anio").notNull(),
    vigenteHasta: text("vigente_hasta").notNull(),
    emitidaEn: timestamp("emitida_en", { withTimezone: true }).notNull(),
    estado: text("estado").notNull().default("vigente"),
  },
  (table) => [
    index("matriculas_tramite_idx").on(table.tramiteId),
    uniqueIndex("matriculas_vehiculo_anio_vigente_idx")
      .on(table.placa, table.anio)
      .where(sql`${table.estado} = 'vigente'`),
  ],
);

export const outboxIntegracion = integracionSchema.table(
  "outbox",
  {
    id: text("id").primaryKey(),
    tramiteId: text("tramite_id").notNull(),
    claveIdempotencia: text("clave_idempotencia").notNull().unique(),
    operacion: text("operacion").notNull(),
    payload: text("payload").notNull(),
    estado: text("estado").notNull().default("pendiente"),
    intentos: integer("intentos").notNull().default(0),
    creadoEn: timestamp("creado_en", { withTimezone: true }).notNull(),
    actualizadoEn: timestamp("actualizado_en", { withTimezone: true }).notNull(),
  },
  (table) => [
    index("outbox_estado_idx").on(table.estado),
    uniqueIndex("outbox_tramite_operacion_idx").on(table.tramiteId, table.operacion),
  ],
);
