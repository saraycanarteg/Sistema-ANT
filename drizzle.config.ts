import { defineConfig } from "drizzle-kit";
import { urlAdmin } from "./scripts/db/admin";

try {
  process.loadEnvFile(".env");
} catch {}

export default defineConfig({
  dialect: "postgresql",
  schema: "./lib/*/schema.ts",
  // Migraciones como dueño de las tablas; la app usa DATABASE_URL (rol sin DDL).
  dbCredentials: { url: urlAdmin() },
  schemaFilter: ["identidad", "tramites", "registro", "integracion", "pagos", "turnos", "rtv", "auditoria"],
});
