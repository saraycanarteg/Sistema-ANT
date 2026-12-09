// Pruebas contra PostgreSQL (requiere pnpm db:reset antes).
// node --env-file-if-exists=.env --import tsx --test lib/audit/pruebas/bitacora.test.ts
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { eq, sql as q } from "drizzle-orm";
import { db, sql } from "../../db";
import { audit } from "../index";
import { emitFallidos, listarEventos, verificarBitacora } from "../bitacora";
import { descifrar, refDe } from "../claves";
import { boveda } from "../schema";

after(() => sql.end());

const total = async () => Number((await db.execute(q`select count(*)::int as n from auditoria.eventos`))[0].n);

for (const op of [
  "update auditoria.eventos set actor = 'intruso' where seq = 1",
  "delete from auditoria.eventos where seq = 1",
  "truncate auditoria.eventos",
]) {
  test(`el trigger rechaza: ${op.split(" ")[0].toUpperCase()}`, async () => {
    await assert.rejects(sql.unsafe(op), /solo inserción/);
  });
}

test("50 emit simultáneos: 50 eventos seguidos y la cadena no se bifurca", async () => {
  // Lote propio: otros archivos de prueba corren en paralelo y también escriben eventos.
  const lote = `l${Date.now()}`;
  const delLote = async () =>
    Number((await db.execute(q`select count(*)::int as n from auditoria.eventos where tramite_id like ${`prueba-conc-${lote}-%`}`))[0].n);
  const antes = await total();
  const fallidosAntes = emitFallidos();
  await Promise.all(
    Array.from({ length: 50 }, (_, i) =>
      audit.emit({ tramiteId: `prueba-conc-${lote}-${i}`, tipo: "prueba.concurrencia", actor: "sistema", datos: { i } }),
    ),
  );
  assert.equal(emitFallidos(), fallidosAntes, "ningún emit debe fallar");
  assert.equal(await delLote(), 50);
  assert.ok((await total()) - antes >= 50);
  const v = await verificarBitacora();
  assert.equal(v.integra, true, v.motivo);
  assert.equal(v.cabeza?.seq, v.total, "seq sin huecos: la cabeza es igual al total");
});

test("emit sanea, marca y guarda en la bóveda un dato descifrable", async () => {
  const tramiteId = `prueba-saneo-${Date.now()}`;
  await audit.emit({
    tramiteId,
    tipo: "prueba.saneo",
    actor: "p-ventanilla1",
    datos: { placa: "PDA-1005", estado: "pagado" },
    datosPersonales: { cedula: "1700000019" },
  });
  const [evento] = await listarEventos(tramiteId);
  const texto = JSON.stringify(evento);
  assert.ok(!texto.includes("PDA-1005") && !texto.includes("1700000019"), "nada en claro");
  assert.deepEqual(evento.datos._sanitizado, ["placa"]);
  const ref = refDe("placa", "PDA-1005");
  assert.equal(evento.datos.placa, `boveda:${ref}`);
  const [fila] = await db.select().from(boveda).where(eq(boveda.ref, ref));
  assert.equal(descifrar(fila.cifrado, ref), "PDA-1005");
  assert.equal(fila.titularRef, refDe("cedula", "1700000019"));
});

test("emit nunca lanza: un dato imposible se cuenta como fallido", async () => {
  const antes = emitFallidos();
  await audit.emit({ tipo: "prueba.fallo", actor: "sistema", datos: { n: BigInt(1) } });
  assert.equal(emitFallidos(), antes + 1);
  assert.equal((await verificarBitacora()).integra, true);
});
