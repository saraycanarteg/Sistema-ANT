import { pgSchema } from "drizzle-orm/pg-core";

// Esquema propio del módulo (dueño: Kenned). Solo este módulo lee y escribe aquí.
export const auditoriaSchema = pgSchema("auditoria");
