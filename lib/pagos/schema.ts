import { pgSchema } from "drizzle-orm/pg-core";

// Esquema propio del módulo (dueño: Alexander T.). Solo este módulo lee y escribe aquí.
export const pagosSchema = pgSchema("pagos");
