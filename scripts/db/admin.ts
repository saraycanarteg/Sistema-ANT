// URL del dueño de las tablas: solo para migraciones, SQL y seed. La app nunca la usa
// (se conecta con DATABASE_URL, un rol sin privilegios de DDL; ver scripts/db/roles.ts).
export function urlAdmin(): string {
  const url = process.env.DATABASE_ADMIN_URL;
  if (!url) throw new Error("Falta DATABASE_ADMIN_URL (rol dueño de las tablas, ver .env.example)");
  return url;
}
