import { pgSchema } from "drizzle-orm/pg-core";

// Esquema propio del módulo (dueño: Carlos). Solo este módulo lee y escribe aquí.
export const identidadSchema = pgSchema("identidad");
