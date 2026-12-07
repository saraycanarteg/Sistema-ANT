import { pgSchema } from "drizzle-orm/pg-core";

// Esquema propio del módulo (dueño: Alexander). Solo este módulo lee y escribe aquí.
export const turnosSchema = pgSchema("turnos");
