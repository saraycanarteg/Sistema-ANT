import { defineConfig } from "drizzle-kit";

try {
  process.loadEnvFile(".env");
} catch {}

const migrationUrl = process.env.DATABASE_MIGRATION_URL;
if (!migrationUrl) throw new Error("DATABASE_MIGRATION_URL es obligatorio para aplicar esquemas");

export default defineConfig({
  dialect: "postgresql",
  schema: "./lib/*/schema.ts",
  dbCredentials: { url: migrationUrl },
  schemaFilter: ["identidad", "tramites", "registro", "integracion", "pagos", "turnos", "rtv", "auditoria"],
});
