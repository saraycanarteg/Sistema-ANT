// Prueba de integración del cierre con el legado caído (escenario E8 del plan): tumbar el SUIT,
// cerrar, levantarlo y procesar la cola dos veces debe dar una sola matrícula. Usa la base local
// con un trámite y una placa sintéticos, y borra lo que crea.
import assert from "node:assert/strict";
import { randomInt } from "node:crypto";
import { after, before, test } from "node:test";
import { eq } from "drizzle-orm";
import { ErrorDominio, type EstadoTramite, type Tramite } from "@/lib/contracts";
import { db, sql } from "@/lib/db";
import { tramites } from "@/lib/tramites";
import { tramitesTabla } from "@/lib/tramites/schema";
import { procesarPendientes, setLegadoCaido, solicitarCierre } from "../index";
import { matriculas, outboxIntegracion } from "../schema";

process.env.MODO_INTEGRACION = "legado";

const letra = () => String.fromCodePoint(65 + randomInt(26));
const PLACA = `Y${letra()}${letra()}-${1000 + randomInt(9000)}`;
const CAMINO: EstadoTramite[] = [
  "prevalidado",
  "pagado",
  "turno_reservado",
  "rtv_en_curso",
  "rtv_aprobada",
  "cierre_solicitado",
];
const estadoLegado = (globalThis as unknown as { __integracionEstado: { legadoCaido: boolean } }).__integracionEstado;
let tramite: Tramite;

const matriculasDelTramite = () => db.select().from(matriculas).where(eq(matriculas.tramiteId, tramite.id));
const colaDelTramite = () => db.select().from(outboxIntegracion).where(eq(outboxIntegracion.tramiteId, tramite.id));

before(async () => {
  const creado = await tramites.crear({ placa: PLACA, tipo: "renovacion", cedulaSolicitante: "1700000084" });
  for (const estado of CAMINO) await tramites.setEstado(creado.id, estado, "prueba");
  tramite = (await tramites.get(creado.id)) as Tramite;
});

after(async () => {
  estadoLegado.legadoCaido = false;
  if (tramite) {
    await db.delete(outboxIntegracion).where(eq(outboxIntegracion.tramiteId, tramite.id));
    await db.delete(matriculas).where(eq(matriculas.tramiteId, tramite.id));
    await db.delete(tramitesTabla).where(eq(tramitesTabla.id, tramite.id));
  }
  await sql.end();
});

test("con el legado caído el cierre queda en cola una sola vez aunque se repita", async () => {
  await setLegadoCaido(true, "prueba");

  for (let intento = 0; intento < 2; intento++) {
    await assert.rejects(
      solicitarCierre(tramite, "operador-prueba"),
      (e) => e instanceof ErrorDominio && e.codigo === "SUIT_NO_DISPONIBLE",
    );
  }

  const cola = await colaDelTramite();
  assert.equal(cola.length, 1, "la clave de idempotencia debe dejar una sola fila en la cola");
  assert.equal(cola[0].estado, "pendiente");
  assert.equal((await matriculasDelTramite()).length, 0, "sin acuse del registro no hay matrícula");
  assert.equal((await tramites.get(tramite.id))?.estado, "cierre_solicitado");
  await assert.rejects(
    procesarPendientes("prueba"),
    (e) => e instanceof ErrorDominio && e.codigo === "SUIT_NO_DISPONIBLE",
  );
});

test("al levantar el legado y procesar dos veces se emite una sola matrícula", async () => {
  // Levantar el legado ya procesa la cola; las dos pasadas siguientes no deben emitir nada.
  await setLegadoCaido(false, "prueba");
  assert.equal(await procesarPendientes("prueba"), 0);
  assert.equal(await procesarPendientes("prueba"), 0);

  const emitidas = await matriculasDelTramite();
  assert.equal(emitidas.length, 1, "debe existir exactamente una matrícula");
  assert.equal(emitidas[0].estado, "vigente");
  assert.equal((await tramites.get(tramite.id))?.estado, "matriculado");
  const cola = await colaDelTramite();
  assert.equal(cola.length, 1);
  assert.equal(cola[0].estado, "procesado");
});
