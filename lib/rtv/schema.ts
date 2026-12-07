import { boolean, index, integer, pgSchema, serial, text, timestamp } from "drizzle-orm/pg-core";

export const rtvSchema = pgSchema("rtv");

export const atencionesRtv = rtvSchema.table(
  "atenciones_rtv",
  {
    turnoId: text("turno_id").primaryKey(),
    tramiteId: text("tramite_id").notNull(),
    placa: text("placa").notNull(),
    sedeId: text("sede_id").notNull(),
    fecha: text("fecha").notNull(),
    estado: text("estado").notNull(),
    resultado: text("resultado"),
    defectos: text("defectos").array().notNull().default([]),
    operadorId: text("operador_id").notNull(),
    reRevision: boolean("re_revision").notNull().default(false),
    reRevisionesUsadas: integer("re_revisiones_usadas").notNull().default(0),
    creadoEn: timestamp("creado_en", { withTimezone: true }).notNull(),
    actualizadoEn: timestamp("actualizado_en", { withTimezone: true }).notNull(),
  },
  (table) => [
    index("atenciones_rtv_tramite_idx").on(table.tramiteId),
    index("atenciones_rtv_fecha_idx").on(table.fecha),
  ],
);

export const resultadosRtv = rtvSchema.table(
  "resultados_rtv",
  {
    id: text("id").primaryKey(),
    seq: serial("seq").notNull(),
    turnoId: text("turno_id")
      .notNull()
      .references(() => atencionesRtv.turnoId, { onDelete: "cascade" }),
    tramiteId: text("tramite_id").notNull(),
    resultado: text("resultado").notNull(),
    defectos: text("defectos").array().notNull().default([]),
    operadorId: text("operador_id").notNull(),
    reRevision: boolean("re_revision").notNull().default(false),
    en: timestamp("en", { withTimezone: true }).notNull(),
  },
  (table) => [index("resultados_rtv_tramite_idx").on(table.tramiteId)],
);
