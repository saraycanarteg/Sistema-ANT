import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  pgSchema,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export const turnosSchema = pgSchema("turnos");

export const slots = turnosSchema.table(
  "slots",
  {
    id: text("id").primaryKey(),
    sedeId: text("sede_id").notNull(),
    servicio: text("servicio").notNull(),
    fecha: text("fecha").notNull(),
    hora: text("hora").notNull(),
    capacidad: integer("capacidad").notNull(),
    ocupados: integer("ocupados").notNull().default(0),
  },
  (table) => [
    uniqueIndex("slots_franja_idx").on(table.sedeId, table.servicio, table.fecha, table.hora),
    index("slots_fecha_idx").on(table.fecha),
    check("slots_capacidad_positiva", sql`${table.capacidad} > 0`),
    check("slots_ocupados_rango", sql`${table.ocupados} >= 0 AND ${table.ocupados} <= ${table.capacidad}`),
  ],
);

export const turnosTabla = turnosSchema.table(
  "turnos",
  {
    id: text("id").primaryKey(),
    tramiteId: text("tramite_id").notNull(),
    placa: text("placa").notNull(),
    municipioId: text("municipio_id").notNull(),
    slotId: text("slot_id").notNull(),
    sedeId: text("sede_id").notNull(),
    servicio: text("servicio").notNull(),
    fecha: text("fecha").notNull(),
    hora: text("hora").notNull(),
    estado: text("estado").notNull().default("vigente"),
    reprogramaciones: integer("reprogramaciones").notNull().default(0),
    tokenHash: text("token_hash").notNull(),
    tokenExpiraEn: timestamp("token_expira_en", { withTimezone: true }).notNull(),
    consumidoEn: timestamp("consumido_en", { withTimezone: true }),
    creadoEn: timestamp("creado_en", { withTimezone: true }).notNull(),
    actualizadoEn: timestamp("actualizado_en", { withTimezone: true }).notNull(),
  },
  (table) => [
    index("turnos_tramite_idx").on(table.tramiteId),
    index("turnos_fecha_idx").on(table.fecha),
    check("turnos_servicio_valido", sql`${table.servicio} IN ('rtv', 'ventanilla')`),
    check("turnos_estado_valido", sql`${table.estado} IN ('vigente', 'cancelado', 'consumido')`),
    check("turnos_reprogramaciones_positivas", sql`${table.reprogramaciones} >= 0`),
    uniqueIndex("turnos_tramite_vigente_idx")
      .on(table.tramiteId)
      .where(sql`${table.estado} = 'vigente'`),
  ],
);

export const listaEspera = turnosSchema.table(
  "lista_espera",
  {
    id: text("id").primaryKey(),
    tramiteId: text("tramite_id").notNull(),
    sedeId: text("sede_id").notNull(),
    fecha: text("fecha").notNull(),
    servicio: text("servicio").notNull(),
    creadoEn: timestamp("creado_en", { withTimezone: true }).notNull(),
  },
  (table) => [
    uniqueIndex("lista_espera_unica_idx").on(table.tramiteId, table.sedeId, table.fecha, table.servicio),
    index("lista_espera_franja_idx").on(table.sedeId, table.servicio, table.fecha),
  ],
);
