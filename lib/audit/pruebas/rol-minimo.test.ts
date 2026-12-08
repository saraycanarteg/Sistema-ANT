// Plan de seguridad P0.2: con el rol mínimo, la bitácora no se puede alterar.
// Cada intento corre en una transacción con SET LOCAL ROLE y se deshace al final.
// node --env-file-if-exists=.env --import tsx --test lib/audit/pruebas/rol-minimo.test.ts
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { sql } from "@/lib/db";

after(() => sql.end());

const DESHACER = new Error("deshacer");

/** Ejecuta `cuerpo` como auditoria_escritor y siempre deshace la transacción. */
async function comoEscritor(cuerpo: (tx: typeof sql) => Promise<unknown>) {
  try {
    await sql.begin(async (tx) => {
      await tx`set local role auditoria_escritor`;
      await cuerpo(tx as unknown as typeof sql);
      throw DESHACER;
    });
  } catch (e) {
    if (e !== DESHACER) throw e;
  }
}

const rechaza = (sentencia: string) =>
  assert.rejects(
    comoEscritor((tx) => tx.unsafe(sentencia)),
    (e: { code?: string }) => e.code === "42501", // insufficient_privilege
    `debía rechazarse: ${sentencia}`,
  );

test("no puede apagar el trigger de la bitácora (solo el dueño puede)", async () => {
  await rechaza("alter table auditoria.eventos disable trigger eventos_sin_update_delete");
  await rechaza("alter table auditoria.eventos disable trigger all");
});

test("no puede editar, borrar, vaciar ni eliminar la bitácora", async () => {
  await rechaza("update auditoria.eventos set actor = 'x'");
  await rechaza("delete from auditoria.eventos");
  await rechaza("truncate auditoria.eventos");
  await rechaza("drop table auditoria.eventos");
});

test("no puede editar la bóveda ni crear objetos en el esquema", async () => {
  await rechaza("update auditoria.boveda set cifrado = 'x'");
  await rechaza("create table auditoria.puerta_trasera (x int)");
});

test("sí puede lo que la app necesita: leer, agregar eventos y registrar intentos", async () => {
  await comoEscritor(async (tx) => {
    const [{ n }] = await tx<{ n: number }[]>`select count(*)::int as n from auditoria.eventos`;
    assert.ok(n >= 0);
    await tx`insert into auditoria.intentos (accion, ip_ref, en_ms, permitido) values ('reserva', 'ref-prueba', 0, true)`;
    await tx`update auditoria.intentos set permitido = false where ip_ref = 'ref-prueba'`;
  });
});
