import { strict as assert } from "node:assert";
import { test } from "node:test";
import { verificarSolicitante } from "./autorizacion";

test("solo el solicitante puede acceder a su trámite", () => {
  assert.doesNotThrow(() => verificarSolicitante("1700000019", "1700000019"));
  assert.throws(() => verificarSolicitante("1700000027", "1700000019"), { codigo: "ACCESO_DENEGADO" });
});

test("una sesión sin identidad confirmada informa que el servicio no está disponible", () => {
  assert.throws(() => verificarSolicitante("1700000019", ""), { codigo: "SERVICIO_NO_DISPONIBLE" });
});
