import { bigint, bigserial, boolean, index, pgSchema, primaryKey, text } from "drizzle-orm/pg-core";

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

// ── Antifraude (lib/antifraude) ─────────────────────────────────────────────
// Cada llamada a antifraude.evaluar deja un intento. IP, dispositivo y cédula se guardan
// solo como referencia HMAC (refDe): sirven para contar repeticiones sin guardarlos.
export const intentos = auditoriaSchema.table(
  "intentos",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    accion: text("accion").notNull(), // otp | reserva | pago | consulta_historica
    ipRef: text("ip_ref").notNull(),
    dispositivoRef: text("dispositivo_ref"),
    cedulaRef: text("cedula_ref"),
    enMs: bigint("en_ms", { mode: "number" }).notNull(), // hoy().getTime(): ventanas de tiempo
    permitido: boolean("permitido").notNull(),
  },
  (t) => [
    index("intentos_ip_idx").on(t.accion, t.ipRef, t.enMs),
    index("intentos_dispositivo_idx").on(t.accion, t.dispositivoRef, t.enMs),
    index("intentos_cedula_idx").on(t.accion, t.cedulaRef, t.enMs),
  ],
);

// Alerta para revisión humana. El detalle no lleva datos personales.
export const alertas = auditoriaSchema.table(
  "alertas",
  {
    id: text("id").primaryKey(),
    regla: text("regla").notNull(),
    accion: text("accion").notNull(),
    claveRef: text("clave_ref").notNull(), // ref HMAC de la IP, dispositivo o cédula
    detalle: text("detalle").notNull(),
    en: text("en").notNull(),
    enMs: bigint("en_ms", { mode: "number" }).notNull(),
    revisada: boolean("revisada").notNull().default(false),
    revisadaPor: text("revisada_por"),
    revisadaEn: text("revisada_en"),
  },
  (t) => [index("alertas_regla_idx").on(t.regla, t.accion, t.claveRef, t.enMs)],
);

// ── LOPDP (lib/privacidad) ──────────────────────────────────────────────────
// Solicitudes de derechos (acceso, rectificación, eliminación) con plazo de 10 días.
// La cédula solo como referencia HMAC (la misma que usa la bóveda); correo y detalle,
// cifrados: el auditor los necesita para responder, pero no quedan en claro en la base.
export const solicitudesDerechos = auditoriaSchema.table(
  "solicitudes_derechos",
  {
    id: text("id").primaryKey(),
    tipo: text("tipo").notNull(), // acceso | rectificacion | eliminacion
    titularRef: text("titular_ref").notNull(),
    contactoCifrado: text("contacto_cifrado").notNull(), // {correo, detalle} cifrado, AAD = id
    estado: text("estado").notNull().default("pendiente"), // pendiente | atendida | rechazada
    creadaEn: text("creada_en").notNull(),
    venceEn: text("vence_en").notNull(),
    resueltaEn: text("resuelta_en"),
    resueltaPor: text("resuelta_por"),
    resolucion: text("resolucion"), // nota del auditor, sin datos personales
  },
  (t) => [index("solicitudes_titular_idx").on(t.titularRef)],
);

// Seguimiento correctivo de la conciliación: cada diferencia crítica que invalida una
// matrícula abre como máximo un ticket de anulación (excepción de Carlos, 2 supervisores).
// La clave compuesta impide abrir dos tickets por la misma diferencia (doble clic, dos
// auditores a la vez). excepcion_id queda null mientras se crea el ticket.
export const anulacionesConciliacion = auditoriaSchema.table(
  "anulaciones_conciliacion",
  {
    tramiteId: text("tramite_id").notNull(),
    tipoDiferencia: text("tipo_diferencia").notNull(),
    fecha: text("fecha").notNull(), // día conciliado en que se detectó
    excepcionId: text("excepcion_id"),
    abiertaPor: text("abierta_por").notNull(),
    abiertaEn: text("abierta_en").notNull(),
  },
  (t) => [primaryKey({ columns: [t.tramiteId, t.tipoDiferencia] })],
);
