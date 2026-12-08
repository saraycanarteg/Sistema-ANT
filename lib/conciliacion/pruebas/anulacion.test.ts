// Ciclo correctivo: conciliación → ticket de anulación (plan de seguridad P1.6).
// Usa la base (tabla auditoria.anulaciones_conciliacion) y un excepciones.crear falso para
// no depender del módulo de Carlos ni dejar excepciones de prueba en su tabla.
// node --env-file-if-exists=.env --import tsx --test lib/conciliacion/pruebas/anulacion.test.ts
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { after, beforeEach, test } from "node:test";
import { inArray } from "drizzle-orm";
import { db, sql } from "@/lib/db";
import type { Excepcion, PuertoExcepciones } from "@/lib/contracts";
import { anulacionesConciliacion } from "@/lib/audit/schema";
import { abrirAnulacion, anulacionesDe, type Dependencias } from "../anulacion";
import { conciliar } from "../index";
import { fuentesSimuladas } from "../simulado";

const FECHA = "2026-06-15";
const TRAMITES = ["sim-t6", "tramite-sin-turno-demo", "sim-t3"];

function excepcionesFalsas(opciones: { fallar?: boolean; demoraMs?: number } = {}) {
  const llamadas: Parameters<PuertoExcepciones["crear"]>[0][] = [];
  const crear: PuertoExcepciones["crear"] = async (i) => {
    llamadas.push(i);
    if (opciones.demoraMs) await new Promise((r) => setTimeout(r, opciones.demoraMs));
    if (opciones.fallar) throw new Error("excepciones no responde");
    return { id: `exc-${randomUUID()}`, tipo: i.tipo, tramiteId: i.tramiteId ?? null, motivo: i.motivo, solicitanteId: i.solicitanteId, aprobadores: [], estado: "pendiente", venceEn: "" } as Excepcion;
  };
  return { llamadas, deps: { fuentes: fuentesSimuladas, excepciones: { crear } } satisfies Dependencias };
}

const limpiar = () => db.delete(anulacionesConciliacion).where(inArray(anulacionesConciliacion.tramiteId, TRAMITES));
beforeEach(limpiar);
after(async () => {
  await limpiar();
  await sql.end();
});

test("una matrícula sin pago abre un ticket de anulación; el segundo intento no abre otro", async () => {
  const { llamadas, deps } = excepcionesFalsas();
  const primero = await abrirAnulacion({ fecha: FECHA, tramiteId: "sim-t6", tipo: "matricula_sin_pago" }, "auditor-1", deps);
  assert.equal(primero.yaExistia, false);
  assert.equal(llamadas.length, 1);
  assert.equal(llamadas[0].tipo, "anulacion_matricula");
  assert.equal(llamadas[0].tramiteId, "sim-t6");
  assert.match(llamadas[0].motivo, /Conciliación del 2026-06-15/);

  const segundo = await abrirAnulacion({ fecha: FECHA, tramiteId: "sim-t6", tipo: "matricula_sin_pago" }, "auditor-2", deps);
  assert.deepEqual(segundo, { excepcionId: primero.excepcionId, yaExistia: true });
  assert.equal(llamadas.length, 1);
});

test("cinco clics a la vez abren un solo ticket", async () => {
  const { llamadas, deps } = excepcionesFalsas({ demoraMs: 50 });
  const entrada = { fecha: FECHA, tramiteId: "tramite-sin-turno-demo", tipo: "atencion_sin_turno_valido" as const };
  const resultados = await Promise.allSettled(Array.from({ length: 5 }, () => abrirAnulacion(entrada, "auditor-1", deps)));
  assert.equal(llamadas.length, 1);
  const ids = new Set(resultados.filter((r) => r.status === "fulfilled").map((r) => r.value.excepcionId));
  assert.equal(ids.size, 1);
  // Los que llegan mientras se crea el ticket reciben un error claro, no un ticket duplicado.
  for (const r of resultados) {
    if (r.status === "rejected") assert.equal((r.reason as { codigo?: string }).codigo, "TRANSICION_INVALIDA");
  }
});

test("no abre tickets por diferencias que no existen o que no invalidan una matrícula", async () => {
  const { llamadas, deps } = excepcionesFalsas();
  await assert.rejects(
    abrirAnulacion({ fecha: FECHA, tramiteId: "sim-t1", tipo: "matricula_sin_pago" }, "auditor-1", deps),
    (e: { codigo?: string }) => e.codigo === "RECURSO_NO_ENCONTRADO",
  );
  await assert.rejects(
    abrirAnulacion({ fecha: FECHA, tramiteId: "sim-t4", tipo: "turno_sin_pago" }, "auditor-1", deps),
    (e: { codigo?: string }) => e.codigo === "VALIDACION_INVALIDA",
  );
  assert.equal(llamadas.length, 0);
});

test("si excepciones falla no queda la reserva y se puede reintentar", async () => {
  const caida = excepcionesFalsas({ fallar: true });
  const entrada = { fecha: FECHA, tramiteId: "sim-t3", tipo: "atencion_sin_turno_valido" as const };
  await assert.rejects(abrirAnulacion(entrada, "auditor-1", caida.deps));
  const sana = excepcionesFalsas();
  const r = await abrirAnulacion(entrada, "auditor-1", sana.deps);
  assert.equal(r.yaExistia, false);
});

test("el panel ve qué diferencias ya tienen ticket", async () => {
  const { deps } = excepcionesFalsas();
  const { excepcionId } = await abrirAnulacion({ fecha: FECHA, tramiteId: "sim-t6", tipo: "matricula_sin_rtv_aprobada" }, "auditor-1", deps);
  const c = await conciliar(FECHA, fuentesSimuladas);
  assert.deepEqual(await anulacionesDe(c.diferencias), { "matricula_sin_rtv_aprobada:sim-t6": excepcionId });
});
