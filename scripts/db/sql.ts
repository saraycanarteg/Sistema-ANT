import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import postgres from "postgres";

const migrationUrl = process.env.DATABASE_MIGRATION_URL;
if (!migrationUrl) throw new Error("DATABASE_MIGRATION_URL es obligatorio para aplicar SQL");

const sql = postgres(migrationUrl, { max: 1 });

// Ejecuta lib/<módulo>/sql/*.sql en orden alfabético: triggers y funciones que Drizzle no crea.
async function main() {
  try {
    for (const modulo of readdirSync("lib").sort()) {
      const dir = join("lib", modulo, "sql");
      if (!existsSync(dir)) continue;
      for (const archivo of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
        await sql.unsafe(readFileSync(join(dir, archivo), "utf8"));
        console.log(`sql ${modulo}/${archivo} ok`);
      }
    }

    const appPassword = process.env.DB_PASSWORD_APP;
    if (!appPassword) throw new Error("DB_PASSWORD_APP es obligatorio para crear el rol ant_app");
    const [{ literal }] = await sql<{ literal: string }[]>`SELECT quote_literal(${appPassword}) AS literal`;
    const [{ exists }] = await sql<{ exists: boolean }[]>`
      SELECT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'ant_app') AS exists
    `;
    await sql.unsafe(
      `${exists ? "ALTER ROLE" : "CREATE ROLE"} ant_app LOGIN PASSWORD ${literal} NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS`,
    );
    await sql`
      DO $$
      DECLARE r record;
      BEGIN
        FOR r IN
          SELECT rolname
          FROM pg_roles
          WHERE oid IN (
            SELECT roleid FROM pg_auth_members
            WHERE member = (SELECT oid FROM pg_roles WHERE rolname = 'ant_app')
          )
        LOOP
          EXECUTE format('REVOKE %I FROM ant_app', r.rolname);
        END LOOP;
      END
      $$
    `;

    const database = process.env.POSTGRES_DB ?? "ant";
    await sql`REVOKE CREATE ON DATABASE ${sql(database)} FROM ant_app`;
    await sql`GRANT CONNECT ON DATABASE ${sql(database)} TO ant_app`;
    await sql`GRANT USAGE ON SCHEMA identidad, rtv, turnos, pagos, tramites, registro, integracion, auditoria TO ant_app`;
    await sql`REVOKE CREATE ON SCHEMA identidad, rtv, turnos, pagos, tramites, registro, integracion, auditoria FROM ant_app`;
    await sql`
      DO $$
      DECLARE r record;
      BEGIN
        FOR r IN
          SELECT schemaname, tablename
          FROM pg_tables
          WHERE schemaname IN ('identidad','rtv','turnos','pagos','tramites','registro','integracion','auditoria')
        LOOP
          EXECUTE format('REVOKE ALL PRIVILEGES ON TABLE %I.%I FROM ant_app', r.schemaname, r.tablename);
          IF r.schemaname = 'auditoria' AND r.tablename = 'eventos' THEN
            EXECUTE format('GRANT SELECT, INSERT ON TABLE %I.%I TO ant_app', r.schemaname, r.tablename);
          ELSE
            EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE %I.%I TO ant_app', r.schemaname, r.tablename);
          END IF;
        END LOOP;
      END
      $$
    `;
    await sql`REVOKE ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA identidad, rtv, turnos, pagos, tramites, registro, integracion, auditoria FROM ant_app`;
    await sql`GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA identidad, rtv, turnos, pagos, tramites, registro, integracion, auditoria TO ant_app`;
    const [privileges] = await sql<{
      canSelect: boolean;
      canInsert: boolean;
      canUpdate: boolean;
      canDelete: boolean;
      canTruncate: boolean;
      canCreateSchema: boolean;
      canCreateDatabase: boolean;
      hasMembership: boolean;
    }[]>`
      SELECT
        has_table_privilege('ant_app', 'auditoria.eventos', 'SELECT') AS "canSelect",
        has_table_privilege('ant_app', 'auditoria.eventos', 'INSERT') AS "canInsert",
        has_table_privilege('ant_app', 'auditoria.eventos', 'UPDATE') AS "canUpdate",
        has_table_privilege('ant_app', 'auditoria.eventos', 'DELETE') AS "canDelete",
        has_table_privilege('ant_app', 'auditoria.eventos', 'TRUNCATE') AS "canTruncate",
        has_schema_privilege('ant_app', 'auditoria', 'CREATE') AS "canCreateSchema",
        has_database_privilege('ant_app', current_database(), 'CREATE') AS "canCreateDatabase",
        EXISTS (
          SELECT 1 FROM pg_auth_members
          WHERE member = (SELECT oid FROM pg_roles WHERE rolname = 'ant_app')
        ) AS "hasMembership"
    `;
    if (
      !privileges.canSelect ||
      !privileges.canInsert ||
      privileges.canUpdate ||
      privileges.canDelete ||
      privileges.canTruncate ||
      privileges.canCreateSchema ||
      privileges.canCreateDatabase ||
      privileges.hasMembership
    ) {
      throw new Error("Los permisos del rol ant_app no cumplen el mínimo requerido");
    }
    console.log("rol ant_app: permisos mínimos aplicados");
  } finally {
    await sql.end();
  }
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
