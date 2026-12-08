// Pruebas contra PostgreSQL (requiere pnpm db:reset antes).
// node --env-file-if-exists=.env --import tsx --test lib/antifraude/pruebas/antifraude.test.ts
import assert from "node:assert/strict";
import { randomInt } from "node:crypto";
import { after, test } from "node:test";
import { eq, sql as q } from "drizzle-orm";
import { db, sql } from "../../db";
import { antifraude } from "../index";
import { listarAlertas, revisarAlerta } from "../alertas";
import { alertas } from "../../audit/schema";

after(() => sql.end());

// IP y dispositivo distintos en cada corrida: las pruebas no se pisan entre sí.
const ipNueva = () => `10.${randomInt(255)}.${randomInt(255)}.${randomInt(1, 255)}`;

test("20 reservas rápidas desde la misma IP: pasan 5, se bloquean 15 y hay una sola alerta", async () => {
  const ip = ipNueva();
  const r = await Promise.all(Array.from({ length: 20 }, () => antifraude.evaluar({ accion: "reserva", ip })));
  const permitidas = r.filter((x) => x.permitido);
  const bloqueadas = r.filter((x) => !x.permitido);
  assert.equal(permitidas.length, 5);
  assert.equal(bloqueadas.length, 15);
  const ids = new Set(bloqueadas.map((x) => x.alertaId));
  assert.equal(ids.size, 1, "una sola alerta abierta para la ráfaga");
  const [alerta] = await db.select().from(alertas).where(eq(alertas.id, [...ids][0]!));
  assert.equal(alerta.regla, "rafaga_ip");
  assert.ok(!alerta.detalle.includes(ip), "el detalle no lleva la IP");
});

test("más de 3 intentos con la misma cédula en 10 minutos, desde IPs distintas", async () => {
  const cedula = "1700000027";
  // Otra acción para no mezclarse con corridas anteriores de esta misma prueba.
  const accion = "consulta_historica" as const;
  await db.execute(q`delete from auditoria.intentos where accion = ${accion}`);
  const r = [];
  for (let i = 0; i < 4; i++) r.push(await antifraude.evaluar({ accion, ip: ipNueva(), cedula }));
  assert.deepEqual(r.map((x) => x.permitido), [true, true, true, false]);
});

test("las IP y cédulas solo se guardan como referencia HMAC", async () => {
  const ip = ipNueva();
  await antifraude.evaluar({ accion: "otp", ip, cedula: "1700000035", deviceId: "disp-prueba" });
  const filas = await db.execute(q`select * from auditoria.intentos order by id desc limit 1`);
  const texto = JSON.stringify(filas);
  for (const prohibido of [ip, "1700000035", "disp-prueba"]) assert.ok(!texto.includes(prohibido), prohibido);
});

test("una persona revisa la alerta y deja de figurar como pendiente", async () => {
  const ip = ipNueva();
  const r = await Promise.all(Array.from({ length: 7 }, () => antifraude.evaluar({ accion: "reserva", ip })));
  const alertaId = r.find((x) => !x.permitido)?.alertaId;
  assert.ok(alertaId);
  const revisada = await revisarAlerta(alertaId, "p-supervisor1");
  assert.equal(revisada.revisada, true);
  const pendientes = await listarAlertas(false);
  assert.ok(!pendientes.alertas.some((a) => a.id === alertaId));
});
