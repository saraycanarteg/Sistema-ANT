// Prueba de integración: usar exclusivamente la base local de demo recién reiniciada.
import assert from "node:assert/strict";
import { test } from "node:test";
import { CIUDADANOS, VEHICULOS } from "@/lib/contracts/seed";
import { type Sesion } from "@/lib/contracts";
import { sql } from "@/lib/db";
import { tramites } from "@/lib/tramites";
import { configurarFuente, crearOrden, pagarOrden, pagos } from "./index";

test("flujo de prevalidación de doce placas, recuperación SRI y pago idempotente", async () => {
  try {
    let idPago = "";
    for (const v of VEHICULOS) {
      const cedula = v.representanteCedula ?? v.propietarioId;
      const t = await tramites.crear({ placa: v.placa, tipo: "renovacion", cedulaSolicitante: cedula });
      if (v.placa === "PDE-5005") await configurarFuente("SRI", true, "prueba");
      let resultado = await pagos.prevalidar(t.id);
      if (v.placa === "PDE-5005") {
        assert.equal(resultado.haySinRespuesta, true);
        assert.equal((await tramites.get(t.id))?.estado, "prevalidacion_pendiente");
        await configurarFuente("SRI", false, "prueba");
        resultado = await pagos.prevalidar(t.id);
      }
      assert.equal(resultado.haySinRespuesta, false);
      assert.equal(resultado.hayBloqueo, v.placa === "PDC-3007");
      assert.equal(resultado.requiereRtv, !v.exento);
      assert.equal((await tramites.get(t.id))?.estado, resultado.hayBloqueo ? "bloqueado" : "prevalidado");
      if (v.placa === "PDA-1005") idPago = t.id;
    }
    assert.ok(idPago);
    const ana = CIUDADANOS[0];
    const sesion: Sesion = { usuarioId: ana.id, cedula: ana.cedula, nombre: ana.nombre, roles: ana.roles, mfa: false, expiraEn: "demo" };
    assert.equal(await pagos.estaPagado(idPago), false);
    const orden = await crearOrden(idPago, sesion);
    const [a,b] = await Promise.all([pagarOrden(orden.id, sesion, "127.0.0.1"), pagarOrden(orden.id, sesion, "127.0.0.1")]);
    assert.deepEqual(a,b);
    assert.equal(await pagos.estaPagado(idPago), true);
    assert.equal((await tramites.get(idPago))?.estado, "pagado");
  } finally {
    await configurarFuente("SRI", false, "prueba").catch(() => {});
    await sql.end();
  }
});
