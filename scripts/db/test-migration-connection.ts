const migrationUrl = process.env.DATABASE_MIGRATION_URL;
if (!migrationUrl) throw new Error("DATABASE_MIGRATION_URL es obligatorio para pruebas de integración");

process.env.DATABASE_URL = migrationUrl;
