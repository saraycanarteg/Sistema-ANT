// Plan de seguridad P2.1: los 401/403 se agrupan para que un escaneo no llene la bitácora.
// Sin base de datos: emitir es una función que guarda los eventos y el reloj es simulado.
// node --env-file-if-exists=.env --import tsx --test lib/audit/pruebas/denegaciones.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import type { PuertoAudit } from "@/lib/contracts";
import { crearAgrupador, normalizarRuta } from "../denegaciones";

type Evento = Parameters<PuertoAudit["emit"]>[0];

function preparar() {
  const eventos: Evento[] = [];
  let t = 0;
  const a = crearAgrupador({ emitir: async (e) => void eventos.push(e), ventanaMs: 60_000, ahora: () => t });
  return { a, eventos, avanzar: (ms: number) => (t += ms) };
}

const escaneo = { codigo: "ACCESO_DENEGADO" as const, ruta: "/api/auditoria/verificar", ip: "10.0.0.66", actor: "ciudadano-1" };

test("mil rechazos iguales en un minuto dejan solo dos eventos: el primero y el resumen", () => {
  const { a, eventos, avanzar } = preparar();
  for (let i = 0; i < 1000; i++) a.registrar(escaneo);
  assert.equal(eventos.length, 1);
  assert.equal(eventos[0].tipo, "acceso.denegado");

  avanzar(60_000);
  a.vaciar();
  assert.equal(eventos.length, 2);
  assert.equal(eventos[1].tipo, "acceso.denegado_resumen");
  assert.equal(eventos[1].datos?.total, 1000);
});

test("un rechazo suelto no genera resumen", () => {
  const { a, eventos, avanzar } = preparar();
  a.registrar(escaneo);
  avanzar(61_000);
  a.vaciar();
  assert.deepEqual(eventos.map((e) => e.tipo), ["acceso.denegado"]);
});

test("recorrer ids cuenta como un solo patrón", () => {
  const { a, eventos } = preparar();
  for (let i = 0; i < 50; i++) a.registrar({ ...escaneo, ruta: `/api/turnos/turno-${1000 + i}` });
  assert.equal(eventos.length, 1);
  assert.equal(eventos[0].datos?.ruta, "/api/turnos/:id");
});

test("orígenes, rutas o códigos distintos se registran por separado", () => {
  const { a, eventos } = preparar();
  a.registrar(escaneo);
  a.registrar({ ...escaneo, ip: "10.0.0.67" });
  a.registrar({ ...escaneo, ruta: "/api/auditoria/exportar" });
  a.registrar({ ...escaneo, codigo: "NO_AUTENTICADO" });
  assert.equal(eventos.length, 4);
});

test("nunca guarda la IP en claro, solo su referencia HMAC", () => {
  const { a, eventos } = preparar();
  a.registrar(escaneo);
  const texto = JSON.stringify(eventos);
  assert.ok(!texto.includes("10.0.0.66"));
  assert.match(String(eventos[0].datos?.origenRef), /^[0-9a-f]{64}$/);
});

test("al pasar la ventana, el siguiente rechazo cierra el resumen anterior y abre otro", () => {
  const { a, eventos, avanzar } = preparar();
  a.registrar(escaneo);
  a.registrar(escaneo);
  avanzar(60_000);
  a.registrar(escaneo);
  assert.deepEqual(eventos.map((e) => e.tipo), ["acceso.denegado", "acceso.denegado_resumen", "acceso.denegado"]);
  assert.equal(eventos[1].datos?.total, 2);
});

test("normaliza rutas: quita la consulta y cambia ids por :id", () => {
  assert.equal(normalizarRuta("/api/turnos/abc-123?x=1"), "/api/turnos/:id");
  assert.equal(normalizarRuta("/api/auditoria/alertas/alr-0f8e2c1a-1111-2222-3333-444455556666/revisar"), "/api/auditoria/alertas/:id/revisar");
  assert.equal(normalizarRuta("/staff/auditoria"), "/staff/auditoria");
});
