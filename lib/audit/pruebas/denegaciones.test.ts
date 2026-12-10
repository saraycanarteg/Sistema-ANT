// Plan de seguridad P2.1: los 401/403 se agrupan para que un escaneo no llene la bitácora.
// Sin base de datos: emitir es una función que guarda los eventos y el reloj es simulado.
// node --env-file-if-exists=.env --import tsx --test lib/audit/pruebas/denegaciones.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import type { PuertoAudit } from "@/lib/contracts";
import { crearAgrupador, normalizarRuta } from "../denegaciones";
import { sanear } from "../sanear";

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

test("escaneo con diccionario: mil rutas distintas desde un origen dejan dos eventos", () => {
  const { a, eventos, avanzar } = preparar();
  // Palabras sin dígitos (como un diccionario real): no las junta la normalización de ids.
  const palabra = (i: number) => [...String(i)].map((d) => "klmnopqrst"[Number(d)]).join("");
  for (let i = 0; i < 1000; i++) a.registrar({ ...escaneo, ruta: `/api/${palabra(i)}-panel` });
  avanzar(60_000);
  a.vaciar();
  assert.deepEqual(eventos.map((e) => e.tipo), ["acceso.denegado", "acceso.denegado_resumen"]);
  const r = eventos[1].datos!;
  assert.equal(r.total, 1000);
  assert.equal(r.rutasDistintas, 1000);
  const muestra = r.muestra as { ruta: string; veces: number }[];
  assert.equal(muestra.length, 10);
  assert.ok(muestra.every((m) => m.veces >= 1 && m.ruta.startsWith("/api/")));
});

test("el resumen ordena la muestra por las rutas más pedidas", () => {
  const { a, eventos } = preparar();
  for (let i = 0; i < 5; i++) a.registrar({ ...escaneo, ruta: "/api/turnos/turno-1234" });
  a.registrar({ ...escaneo, ruta: "/api/admin" });
  a.vaciar(true);
  const muestra = eventos[1].datos?.muestra as { ruta: string; veces: number }[];
  assert.deepEqual(muestra, [
    { ruta: "/api/turnos/:id", veces: 5 },
    { ruta: "/api/admin", veces: 1 },
  ]);
});

test("un rechazo suelto no genera resumen", () => {
  const { a, eventos, avanzar } = preparar();
  a.registrar(escaneo);
  avanzar(61_000);
  a.vaciar();
  assert.deepEqual(eventos.map((e) => e.tipo), ["acceso.denegado"]);
});

test("orígenes o códigos distintos se registran por separado", () => {
  const { a, eventos } = preparar();
  a.registrar(escaneo);
  a.registrar({ ...escaneo, ip: "10.0.0.67" });
  a.registrar({ ...escaneo, codigo: "NO_AUTENTICADO" });
  a.registrar({ ...escaneo, ruta: "/api/auditoria/exportar" }); // mismo origen y código: se agrupa
  assert.equal(eventos.length, 3);
});

test("la IP va en datosPersonales, nunca en datos, y audit.emit la deja solo como referencia", () => {
  const { a, eventos } = preparar();
  a.registrar(escaneo);
  assert.ok(!JSON.stringify(eventos[0].datos).includes("10.0.0.66"));
  assert.equal(eventos[0].datosPersonales?.ip, "10.0.0.66");

  // Lo que hace el servicio de auditoría al recibirlo: la IP pasa cifrada a la bóveda.
  const s = sanear(eventos[0]);
  assert.ok(!JSON.stringify(s.datos).includes("10.0.0.66"));
  assert.match(String((s.datos._boveda as Record<string, string>).ip), /^[0-9a-f]{64}$/);
});

test("funciona sin VAULT_KEY (el proxy de los demás contenedores no la tiene)", () => {
  const antes = process.env.VAULT_KEY;
  delete process.env.VAULT_KEY;
  try {
    const { a, eventos } = preparar();
    a.registrar(escaneo);
    a.registrar(escaneo);
    a.vaciar(true);
    assert.equal(eventos.length, 2);
  } finally {
    if (antes !== undefined) process.env.VAULT_KEY = antes;
  }
});

test("si la auditoría falla, no lanza ni deja promesas rechazadas sin manejar", async () => {
  const sinManejar: unknown[] = [];
  const oyente = (e: unknown) => sinManejar.push(e);
  process.on("unhandledRejection", oyente);
  try {
    let t = 0;
    const rechaza = crearAgrupador({ emitir: () => Promise.reject(new Error("auditoría caída")), ahora: () => t });
    const lanza = crearAgrupador({
      emitir: () => {
        throw new Error("auditoría caída");
      },
      ahora: () => t,
    });
    for (const a of [rechaza, lanza]) {
      assert.doesNotThrow(() => {
        a.registrar(escaneo);
        a.registrar(escaneo);
        t += 60_000;
        a.vaciar();
      });
    }
    await new Promise((r) => setTimeout(r, 20));
    assert.deepEqual(sinManejar, []);
  } finally {
    process.off("unhandledRejection", oyente);
  }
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
