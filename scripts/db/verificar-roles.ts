import postgres from "postgres";
import { urlAdmin } from "./admin";
import { ESQUEMAS, ROLES } from "./lista-roles";

// Prueba los roles de scripts/db/roles.ts contra la base: cada uno entra con su clave y
// intenta lo que no debería poder. Termina con código 1 si algún permiso sobra o falta.
// pnpm db:roles:verificar (después de pnpm db:reset).

type Resultado = { rol: string; prueba: string; ok: boolean; detalle?: string };

const urlDe = (rol: string, clave: string) => {
  const u = new URL(urlAdmin());
  u.username = rol;
  u.password = clave;
  return u.toString();
};

async function intenta(cliente: postgres.Sql, consulta: string): Promise<string | null> {
  try {
    await cliente.unsafe(consulta);
    return null;
  } catch (e) {
    return (e as { code?: string }).code ?? "error";
  }
}

async function main() {
  const admin = postgres(urlAdmin(), { max: 1, onnotice: () => {} });
  // Una tabla cualquiera por esquema para probar lectura.
  const tablas = await admin<{ esquema: string; tabla: string }[]>`
    select distinct on (schemaname) schemaname as esquema, tablename as tabla
    from pg_tables where schemaname in ${admin(ESQUEMAS)} order by schemaname, tablename`;
  await admin.end();
  const tablaDe = new Map(tablas.map((t) => [t.esquema, `${t.esquema}.${t.tabla}`]));

  const resultados: Resultado[] = [];
  const anota = (rol: string, prueba: string, ok: boolean, detalle?: string) =>
    resultados.push({ rol, prueba, ok, detalle });

  for (const { rol, variable, esquemas } of ROLES) {
    const cliente = postgres(urlDe(rol, process.env[variable] ?? ""), { max: 1, onnotice: () => {} });
    const entra = await intenta(cliente, "select 1");
    anota(rol, "entra con su clave", entra === null, entra ?? undefined);
    if (entra !== null) {
      await cliente.end();
      continue;
    }

    for (const e of ESQUEMAS) {
      const tabla = tablaDe.get(e);
      if (!tabla) continue;
      const fallo = await intenta(cliente, `select 1 from ${tabla} limit 1`);
      if (esquemas.includes(e)) anota(rol, `lee ${e}`, fallo === null, fallo ?? undefined);
      else anota(rol, `no lee ${e}`, fallo === "42501", fallo ?? "pudo leer");
    }

    // DDL: ni tablas nuevas ni cambios en las existentes (apagar un trigger es un ALTER).
    const esquema = esquemas[0];
    const crear = await intenta(cliente, `create table ${esquema}.prueba_roles (i int)`);
    anota(rol, "no crea tablas", crear === "42501", crear ?? "pudo crear");
    if (crear === null) await intenta(cliente, `drop table ${esquema}.prueba_roles`);

    if (esquemas.includes("auditoria")) {
      const trigger = await intenta(
        cliente,
        "alter table auditoria.eventos disable trigger eventos_sin_update_delete",
      );
      anota(rol, "no apaga el trigger de la bitácora", trigger === "42501", trigger ?? "pudo apagarlo");
      if (trigger === null) {
        await intenta(cliente, "alter table auditoria.eventos enable trigger eventos_sin_update_delete");
      }
      // Ninguna fila coincide: si el permiso existiera, la sentencia pasaría sin tocar nada.
      for (const op of ["update auditoria.eventos set actor = actor where seq < 0", "delete from auditoria.eventos where seq < 0"]) {
        const fallo = await intenta(cliente, op);
        anota(rol, `no ${op.split(" ")[0]} en la bitácora`, fallo === "42501", fallo ?? "permitido");
      }
    }
    await cliente.end();
  }

  for (const r of resultados) {
    console.log(`${r.ok ? "✓" : "✗"} ${r.rol.padEnd(14)} ${r.prueba}${r.ok ? "" : `  (${r.detalle})`}`);
  }
  const fallidas = resultados.filter((r) => !r.ok).length;
  console.log(`\n${resultados.length - fallidas}/${resultados.length} comprobaciones de privilegios en orden`);
  if (fallidas) process.exit(1);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
