import assert from "node:assert/strict";
import test from "node:test";
import { getSessionSecretKey } from "./jwt";
import { esHorarioLaboralRtv } from "@/lib/rtv/service";

test("P0.3: SESSION_SECRET ausente o menor a 32 bytes lanza error al primer uso", () => {
  const original = process.env.SESSION_SECRET;
  try {
    delete process.env.SESSION_SECRET;
    assert.throws(() => getSessionSecretKey(), /32 bytes/);

    process.env.SESSION_SECRET = "demasiado-corto";
    assert.throws(() => getSessionSecretKey(), /32 bytes/);

    process.env.SESSION_SECRET = "clave-valida-de-mas-de-treinta-y-dos-bytes-000";
    const key = getSessionSecretKey();
    assert.ok(key.byteLength >= 32);
  } finally {
    if (original === undefined) {
      delete process.env.SESSION_SECRET;
    } else {
      process.env.SESSION_SECRET = original;
    }
  }
});

test("P1.5: horario laboral RTV en America/Guayaquil (07:00 a 17:59)", () => {
  assert.equal(esHorarioLaboralRtv(new Date("2026-06-15T11:59:00Z")), false); // 06:59 EC
  assert.equal(esHorarioLaboralRtv(new Date("2026-06-15T12:00:00Z")), true); // 07:00 EC
  assert.equal(esHorarioLaboralRtv(new Date("2026-06-15T17:30:00Z")), true); // 12:30 EC
  assert.equal(esHorarioLaboralRtv(new Date("2026-06-15T22:59:00Z")), true); // 17:59 EC
  assert.equal(esHorarioLaboralRtv(new Date("2026-06-15T23:00:00Z")), false); // 18:00 EC
  assert.equal(esHorarioLaboralRtv(new Date("2026-06-16T03:00:00Z")), false); // 22:00 EC
});
