// Pruebas sin base de datos, con los datos fijos de lib/conciliacion/simulado.ts.
// node --env-file-if-exists=.env --import tsx --test lib/conciliacion/pruebas/conciliacion.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { conciliar, type Fuentes } from "../index";
import { fuentesSimuladas } from "../simulado";

test("señala la atención sin turno que siembra Carlos y la de un turno cancelado", async () => {
  const c = await conciliar("2026-06-15", fuentesSimuladas);
  const sinTurno = c.diferencias.filter((d) => d.tipo === "atencion_sin_turno_valido");
  assert.deepEqual(sinTurno.map((d) => d.turnoId).sort((a, b) => String(a).localeCompare(String(b))), ["turno-3", "turno-inexistente-9999"]);
  assert.equal(c.cuadra, false);
});

test("más atendidos que turnos por sede; la re-revisión no cuenta doble", async () => {
  const c = await conciliar("2026-06-15", fuentesSimuladas);
  assert.deepEqual(c.porSede.find((s) => s.sedeId === "quito-norte"), { sedeId: "quito-norte", turnos: 3, atendidos: 4 });
  const d = c.diferencias.find((x) => x.tipo === "mas_atendidos_que_turnos");
  assert.equal(d?.sedeId, "quito-norte");
});

test("una diferencia de cada tipo y ninguna de más", async () => {
  const c = await conciliar("2026-06-15", fuentesSimuladas);
  const resumen = c.diferencias.map((d) => `${d.tipo}:${d.tramiteId ?? d.sedeId}`).sort((a, b) => Number(a > b) - Number(a < b));
  assert.deepEqual(resumen, [
    "atencion_sin_turno_valido:sim-t3",
    "atencion_sin_turno_valido:tramite-sin-turno-demo",
    "mas_atendidos_que_turnos:quito-norte",
    "matricula_sin_pago:sim-t6",
    "matricula_sin_rtv_aprobada:sim-t6",
    "pagado_sin_turno:sim-t5",
    "turno_sin_pago:sim-t4",
  ]);
  // El exento (sim-t7) se matricula sin RTV sin que salte nada; el pagado sin turno es aviso.
  assert.equal(c.diferencias.find((d) => d.tipo === "pagado_sin_turno")?.severidad, "aviso");
});

test("un día sin movimientos cuadra", async () => {
  const vacio: Fuentes = { ...fuentesSimuladas, turnosDelDia: async () => [], rtvDelDia: async () => [], pagosDelDia: async () => [], matriculasDelDia: async () => [] };
  const c = await conciliar("2026-06-15", vacio);
  assert.equal(c.cuadra, true);
  assert.equal(c.diferencias.length, 0);
});
