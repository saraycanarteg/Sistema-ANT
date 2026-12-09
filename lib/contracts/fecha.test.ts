import assert from "node:assert/strict";
import { test } from "node:test";
import { hoy } from "./fecha";

test("hoy rechaza fechas de demostración en producción", () => {
  const variables = ["ANT_ENTORNO", "DEMO_FECHA", "NEXT_PUBLIC_DEMO_FECHA"];
  const originales = new Map(variables.map((key) => [key, process.env[key]]));
  try {
    process.env.ANT_ENTORNO = "produccion";
    delete process.env.DEMO_FECHA;
    delete process.env.NEXT_PUBLIC_DEMO_FECHA;

    for (const key of ["DEMO_FECHA", "NEXT_PUBLIC_DEMO_FECHA"]) {
      process.env[key] = "2026-06-15";
      assert.throws(() => hoy(), /DEMO_FECHA no está permitido en producción/);
      delete process.env[key];
    }

    assert.ok(hoy() instanceof Date);
  } finally {
    for (const key of variables) {
      const original = originales.get(key);
      if (original === undefined) delete process.env[key];
      else process.env[key] = original;
    }
  }
});
