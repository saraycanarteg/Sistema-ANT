import assert from "node:assert/strict";
import { test } from "node:test";
import { VEHICULOS } from "@/lib/contracts/seed";
import { FUENTES, consultarFuente, obligacionesDemo } from "@/lib/externos";
import { calcularCalendario, hashOrden, resumir, cobrables, totalCentavos } from "./reglas";
const fecha = new Date(2026, 5, 15);
const v = (placa: string) => { const item = VEHICULOS.find(x => x.placa === placa); assert.ok(item); return item; };

test("las doce placas tienen datos para las cinco fuentes y el estado esperado", () => {
  assert.equal(VEHICULOS.length, 12);
  for (const vehiculo of VEHICULOS) {
    const items = obligacionesDemo(vehiculo);
    assert.equal(new Set(items.map(i => i.fuente)).size, FUENTES.length);
    const r = resumir("prueba", vehiculo, items, fecha);
    assert.equal(r.hayBloqueo, vehiculo.placa === "PDC-3007");
    assert.equal(r.requiereRtv, !vehiculo.exento);
    assert.equal(r.haySinRespuesta, false);
    assert.equal(r.totalUsd, totalCentavos(items)/100);
  }
});
test("calendarización, multa y prórroga municipal", () => {
  assert.equal(calcularCalendario(v("PDA-1005"), fecha).situacion, "en_mes");
  assert.equal(calcularCalendario(v("PDB-2003"), fecha).multaRezagoUsd, 25);
  assert.equal(calcularCalendario(v("PDD-4008"), fecha).situacion, "adelantado");
  const gye = { ...v("GDA-2205"), placa: "GDA-2200" };
  assert.equal(calcularCalendario(gye, new Date(2026,11,10)).multaRezagoUsd, 0);
  assert.equal(calcularCalendario(gye, new Date(2026,11,12)).multaRezagoUsd, 50);
});
test("multas pagables, bloqueo no pagable, prefectura y exención", () => {
  assert.ok(cobrables(obligacionesDemo(v("PDB-2003"))).some(i => i.concepto === "multa"));
  assert.ok(!cobrables(obligacionesDemo(v("PDC-3007"))).some(i => i.concepto === "bloqueo"));
  assert.ok(cobrables(obligacionesDemo(v("PDD-4008"))).some(i => i.concepto === "tasa_prefectura"));
  assert.ok(!cobrables(obligacionesDemo(v("PDG-7009"))).some(i => i.concepto === "tasa_rtv"));
});
test("fuente caída, timeout y recuperación", async () => {
  const vehiculo = v("PDE-5005");
  const items = obligacionesDemo(vehiculo);
  const caida = await consultarFuente("SRI", vehiculo, { fuente: "SRI", caida: true, latenciaMs: 0 }, items);
  assert.equal(caida[0].estado, "sin_respuesta");
  assert.notEqual(caida[0].valorUsd, 0);
  assert.equal(totalCentavos(caida), 0);
  assert.equal(resumir("prueba", vehiculo, caida, fecha).haySinRespuesta, true);
  const timeout = await consultarFuente("SRI", vehiculo, { fuente: "SRI", caida: false, latenciaMs: 10 }, items, 5);
  assert.equal(timeout[0].estado, "sin_respuesta");
  const recuperada = await consultarFuente("SRI", vehiculo, { fuente: "SRI", caida: false, latenciaMs: 0 }, items);
  assert.equal(resumir("prueba", vehiculo, recuperada, fecha).haySinRespuesta, false);
});
test("SHA-256 estable ante reordenamiento JSON y sensible a alteración", () => {
  const items = cobrables(obligacionesDemo(v("PDA-1005")));
  const orden = { id: "orden", tramiteId: "tramite", items, totalCentavos: totalCentavos(items), creadaEn: fecha.toISOString() };
  const reordenada = { ...orden, items: items.map(i => ({ ...Object.fromEntries(Object.entries(i).reverse()) }) as typeof i) };
  assert.equal(hashOrden(orden).length, 64);
  assert.equal(hashOrden(orden), hashOrden(reordenada));
  assert.notEqual(hashOrden(orden), hashOrden({ ...orden, totalCentavos: orden.totalCentavos + 1 }));
});
