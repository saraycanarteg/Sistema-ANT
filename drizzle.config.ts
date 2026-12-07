import { defineConfig } from "drizzle-kit";

try {
  process.loadEnvFile(".env");
} catch {}

export default defineConfig({
  dialect: "postgresql",
  schema: "./lib/*/schema.ts",
  dbCredentials: { url: process.env.DATABASE_URL ?? "postgres://ant:ant@localhost:5434/ant" },
  schemaFilter: ["identidad", "tramites", "registro", "integracion", "pagos", "turnos", "rtv", "auditoria"],
});
