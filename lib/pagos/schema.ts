import { boolean, integer, jsonb, pgSchema, text } from "drizzle-orm/pg-core";
import type { Fuente, ItemPrevalidacion, Prevalidacion } from "@/lib/contracts";

export const pagosSchema = pgSchema("pagos");
export const fuentes = pagosSchema.table("fuentes", {
  fuente: text("fuente").$type<Fuente>().primaryKey(),
  caida: boolean("caida").notNull().default(false),
  latenciaMs: integer("latencia_ms").notNull().default(100),
});
export const obligaciones = pagosSchema.table("obligaciones", {
  placa: text("placa").primaryKey(),
  items: jsonb("items").$type<ItemPrevalidacion[]>().notNull(),
});
export const consultas = pagosSchema.table("prevalidaciones", {
  tramiteId: text("tramite_id").primaryKey(),
  resultado: jsonb("resultado").$type<Prevalidacion>().notNull(),
});
export const ordenes = pagosSchema.table("ordenes", {
  id: text("id").primaryKey(),
  tramiteId: text("tramite_id").notNull().unique(),
  items: jsonb("items").$type<ItemPrevalidacion[]>().notNull(),
  totalCentavos: integer("total_centavos").notNull(),
  hash: text("hash").notNull(),
  estado: text("estado").$type<"pendiente" | "pagada">().notNull(),
  creadaEn: text("creada_en").notNull(),
});
export const recibos = pagosSchema.table("recibos", {
  id: text("id").primaryKey(),
  ordenId: text("orden_id").notNull().unique().references(() => ordenes.id),
  tramiteId: text("tramite_id").notNull().unique(),
  totalCentavos: integer("total_centavos").notNull(),
  pagadoEn: text("pagado_en").notNull(),
  fecha: text("fecha").notNull(),
});
export const avisos = pagosSchema.table("avisos", {
  id: text("id").primaryKey(),
  tramiteId: text("tramite_id").notNull(),
  canal: text("canal").$type<"correo" | "sms" | "whatsapp">().notNull(),
  mensaje: text("mensaje").notNull(),
  en: text("en").notNull(),
});
