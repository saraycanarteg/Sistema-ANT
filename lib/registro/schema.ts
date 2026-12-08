import { boolean, integer, pgSchema, text } from "drizzle-orm/pg-core";

// Esquema propio del módulo (dueño: Pablo). Solo este módulo lee y escribe aquí.
export const registroSchema = pgSchema("registro");

export const vehiculos = registroSchema.table("vehiculos", {
  placa: text("placa").primaryKey(),
  vin: text("vin").notNull().unique(),
  municipioId: text("municipio_id").notNull(),
  propietarioId: text("propietario_id").notNull(),
  representanteCedula: text("representante_cedula"),
  anio: integer("anio").notNull(),
  exento: boolean("exento").notNull().default(false),
  convenioMunicipioId: text("convenio_municipio_id"),
});
