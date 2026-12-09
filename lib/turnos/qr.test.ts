import { strict as assert } from "node:assert";
import { test } from "node:test";
import { firmarToken, verificarToken } from "./qr";

test("el QR requiere una clave configurada de al menos 32 caracteres", () => {
  const anterior = process.env.QR_SECRET;
  try {
    delete process.env.QR_SECRET;
    assert.throws(() => firmarToken("turno", new Date("2099-01-01")), /QR_SECRET/);
    process.env.QR_SECRET = "corta";
    assert.throws(() => firmarToken("turno", new Date("2099-01-01")), /QR_SECRET/);
    process.env.QR_SECRET = "x".repeat(32);
    const token = firmarToken("turno", new Date("2099-01-01"));
    assert.equal(verificarToken(token)?.turnoId, "turno");
    process.env.QR_SECRET = "y".repeat(32);
    assert.equal(verificarToken(token), null);
  } finally {
    if (anterior === undefined) delete process.env.QR_SECRET;
    else process.env.QR_SECRET = anterior;
  }
});
