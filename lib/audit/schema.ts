import { bigint, index, pgSchema, text } from "drizzle-orm/pg-core";

// Esquema propio del módulo (dueño: Kenned). Solo este módulo lee y escribe aquí.
export const auditoriaSchema = pgSchema("auditoria");

// Bitácora encadenada. Solo inserción: lib/audit/sql/01-eventos-solo-insercion.sql
// rechaza UPDATE, DELETE y TRUNCATE.
// `datos` y `en` se guardan como TEXTO exacto (no jsonb ni timestamptz): jsonb reordena
// claves y timestamptz cambia de formato al leerse, y eso daría rupturas falsas al
// recalcular el hash. Lo que se lee es, byte a byte, lo que se firmó.
export const eventos = auditoriaSchema.table(
  "eventos",
  {
    seq: bigint("seq", { mode: "number" }).primaryKey(), // 1, 2, 3… sin huecos
    tramiteId: text("tramite_id"),
    tipo: text("tipo").notNull(),
    actor: text("actor").notNull(),
    datos: text("datos").notNull(), // JSON canónico, sin datos personales en claro
    en: text("en").notNull(), // ISO 8601 generado en código con hoy()
    prevHash: text("prev_hash").notNull(),
    hash: text("hash").notNull(),
  },
  (t) => [index("eventos_tramite_idx").on(t.tramiteId)],
);

// Bóveda de datos personales, cifrados con AES-256-GCM. La referencia es
// HMAC-SHA256(tipo, valor): determinista, así el mismo valor tiene siempre la misma
// referencia y se puede borrar todo lo de una persona (LOPDP) sin tocar la cadena.
export const boveda = auditoriaSchema.table(
  "boveda",
  {
    ref: text("ref").primaryKey(),
    tipo: text("tipo").notNull(), // cedula, placa, nombre…
    cifrado: text("cifrado").notNull(), // v1.iv.tag.texto (base64url)
    titularRef: text("titular_ref"), // ref de la cédula que acompañaba al dato, si la hubo
    creadoEn: text("creado_en").notNull(),
  },
  (t) => [index("boveda_titular_idx").on(t.titularRef)],
);
