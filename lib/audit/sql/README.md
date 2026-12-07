Archivos `.sql` que `pnpm db:push` ejecuta después de Drizzle, en orden alfabético
(triggers y funciones que Drizzle no crea). Ejemplo: `01-eventos-solo-insercion.sql`.
Deben poder ejecutarse más de una vez (`CREATE OR REPLACE`, `DROP TRIGGER IF EXISTS`).
