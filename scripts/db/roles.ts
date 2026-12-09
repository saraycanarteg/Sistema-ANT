import postgres from "postgres";
import { urlAdmin } from "./admin";
import { ESQUEMAS, ROLES } from "./lista-roles";

// Roles con privilegios mínimos (plan de seguridad P0.2). El dueño de las tablas (rol de
// DATABASE_ADMIN_URL) queda para migraciones, SQL y seed; la app se conecta con uno de estos:
// - ant_app: el monolito (pnpm dev, perfil app), con los datos de todos los esquemas.
// - svc_<servicio>: un rol por contenedor (perfil servicios), solo con los esquemas de su
//   servicio. Si alguien toma el contenedor de pagos, no puede leer identidad ni la bitácora.
// Ninguno es dueño de nada: no crean ni alteran tablas y no pueden apagar triggers. En
// auditoria.eventos solo SELECT e INSERT: la bitácora no se edita ni con un error de código.
// Idempotente: pnpm db:push lo corre después de cada migración.

const literal = (s: string) => `'${s.replaceAll("'", "''")}'`;

function sentencias(rol: string, clave: string, esquemas: readonly string[], base: string): string[] {
  const salida = [
    `DO $$ BEGIN IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = '${rol}') THEN CREATE ROLE ${rol}; END IF; END $$`,
    `ALTER ROLE ${rol} WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS NOINHERIT PASSWORD ${literal(clave)}`,
    `GRANT CONNECT ON DATABASE "${base}" TO ${rol}`,
  ];
  // Desde cero en cada ejecución: si un esquema sale del mapa, el permiso también se va.
  for (const e of ESQUEMAS) {
    salida.push(
      `REVOKE ALL ON ALL TABLES IN SCHEMA ${e} FROM ${rol}`,
      `REVOKE ALL ON ALL SEQUENCES IN SCHEMA ${e} FROM ${rol}`,
      `REVOKE ALL ON SCHEMA ${e} FROM ${rol}`,
    );
  }
  for (const e of esquemas) {
    salida.push(
      `GRANT USAGE ON SCHEMA ${e} TO ${rol}`,
      `GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA ${e} TO ${rol}`,
      `GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA ${e} TO ${rol}`,
    );
  }
  if (esquemas.includes("auditoria")) {
    salida.push(`REVOKE UPDATE, DELETE ON auditoria.eventos FROM ${rol}`);
  }
  return salida;
}

async function main() {
  const faltan = ROLES.filter((r) => !process.env[r.variable]).map((r) => r.variable);
  if (faltan.length) throw new Error(`Faltan las claves de los roles de base: ${faltan.join(", ")} (ver .env.example)`);

  const sql = postgres(urlAdmin(), { max: 1, onnotice: () => {} });
  const [{ base }] = await sql<{ base: string }[]>`select current_database() as base`;
  // Sin CONNECT ni TEMP para PUBLIC: solo entran los roles a los que se les concede.
  await sql.unsafe(`REVOKE ALL ON DATABASE "${base}" FROM PUBLIC`);
  for (const { rol, variable, esquemas } of ROLES) {
    await sql.begin(async (tx) => {
      for (const s of sentencias(rol, process.env[variable]!, esquemas, base)) await tx.unsafe(s);
    });
    console.log(`rol ${rol}: ${esquemas.join(", ")}`);
  }
  await sql.end();
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
