import { pgSchema } from "drizzle-orm/pg-core";

// Esquema propio del módulo (dueño: Pablo). Solo este módulo lee y escribe aquí.
export const integracionSchema = pgSchema("integracion");
