import postgres from "postgres";
import { urlAdmin } from "./admin";

// SOLO DEMO (escenario E9, caso de abuso MA-04). Con roles mínimos la app ya no puede apagar
// el trigger de la bitácora; quien sí puede es un DBA con la clave del dueño de las tablas.
// Este script hace de ese DBA: apaga el trigger, cambia un evento y lo vuelve a encender.
// Después, "Verificar cadena" en /staff/auditoria muestra dónde se rompió.
// pnpm db:alterar-bitacora [seq]

async function main() {
  const sql = postgres(urlAdmin(), { max: 1, onnotice: () => {} });
  const [{ ultimo }] = await sql<{ ultimo: number | null }[]>`select max(seq)::int as ultimo from auditoria.eventos`;
  if (!ultimo || ultimo < 2) throw new Error("La bitácora necesita al menos 2 eventos");
  const seq = Number(process.argv[2] ?? Math.ceil(ultimo / 2));
  if (!Number.isInteger(seq) || seq < 1 || seq > ultimo) throw new Error(`No existe el evento ${process.argv[2]}`);

  await sql.begin(async (tx) => {
    await tx`alter table auditoria.eventos disable trigger eventos_sin_update_delete`;
    await tx`update auditoria.eventos set actor = 'admin.base.datos' where seq = ${seq}`;
    await tx`alter table auditoria.eventos enable trigger eventos_sin_update_delete`;
  });
  await sql.end();
  console.log(`Evento ${seq} alterado como DBA. Verifica la cadena en /staff/auditoria.`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
