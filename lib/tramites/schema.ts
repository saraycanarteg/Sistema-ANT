import { sql } from "drizzle-orm";
import { index, pgSchema, serial, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

// Esquema propio del módulo (dueño: Pablo). Solo este módulo lee y escribe aquí.
export const tramitesSchema = pgSchema("tramites");

export const tramitesTabla = tramitesSchema.table(
  "tramites",
  {
    id: text("id").primaryKey(),
    placa: text("placa").notNull(),
    tipo: text("tipo").notNull(),
    cedulaSolicitante: text("cedula_solicitante").notNull(),
    municipioId: text("municipio_id").notNull(),
    estado: text("estado").notNull().default("iniciado"),
    creadoEn: timestamp("creado_en", { withTimezone: true }).notNull(),
    actualizadoEn: timestamp("actualizado_en", { withTimezone: true }).notNull(),
  },
  (table) => [
    index("tramites_cedula_idx").on(table.cedulaSolicitante),
    index("tramites_placa_idx").on(table.placa),
    index("tramites_estado_idx").on(table.estado),
    uniqueIndex("tramites_abiertos_placa_idx")
      .on(table.placa)
      .where(sql`${table.estado} NOT IN ('matriculado', 'anulado', 'rtv_rechazada')`),
  ],
);

export const historialTramites = tramitesSchema.table(
  "historial",
  {
    id: serial("id").primaryKey(),
    tramiteId: text("tramite_id")
      .notNull()
      .references(() => tramitesTabla.id, { onDelete: "cascade" }),
    estado: text("estado").notNull(),
    en: timestamp("en", { withTimezone: true }).notNull(),
    actor: text("actor").notNull(),
    motivo: text("motivo"),
  },
  (table) => [
    index("historial_tramite_idx").on(table.tramiteId),
  ],
);
