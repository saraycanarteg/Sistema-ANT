// Pruebas contra PostgreSQL (requiere pnpm db:reset antes).
// node --env-file-if-exists=.env --import tsx --test lib/privacidad/pruebas/privacidad.test.ts
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { eq, or } from "drizzle-orm";
import { db, sql } from "../../db";
import { audit } from "../../audit";
import { verificarBitacora } from "../../audit/bitacora";
import { refDe } from "../../audit/claves";
import { boveda, solicitudesDerechos } from "../../audit/schema";
import { antifraude } from "../../antifraude";
import { listarSolicitudes, registrarSolicitud, resolverSolicitud } from "../index";

after(() => sql.end());

const CEDULA = "1700000084"; // Héctor Sintético, del seed
const titular = refDe("cedula", CEDULA);
const deTitular = or(eq(boveda.ref, titular), eq(boveda.titularRef, titular));

test("registrar solo guarda referencias y cifrado; responde { id, venceEn } a 10 días", async () => {
  const r = await registrarSolicitud({ cedula: CEDULA, correo: "hector@demo.ec", tipo: "acceso", detalle: "Quiero saber qué datos tienen" });
  assert.match(r.id, /^lopdp-/);
  const [fila] = await db.select().from(solicitudesDerechos).where(eq(solicitudesDerechos.id, r.id));
  // Desde la fecha de creación (hoy() con DEMO_FECHA), no desde el reloj real.
  assert.equal((new Date(r.venceEn).getTime() - new Date(fila.creadaEn).getTime()) / 86_400_000, 10);
  const texto = JSON.stringify(fila);
  for (const prohibido of [CEDULA, "hector@demo.ec", "qué datos"]) assert.ok(!texto.includes(prohibido), prohibido);
});

test("una cédula con dígito verificador inválido se rechaza", async () => {
  await assert.rejects(
    registrarSolicitud({ cedula: "1700000085", correo: "x@demo.ec", tipo: "acceso", detalle: "detalle suficiente" }),
    /Cédula inválida/,
  );
});

test("eliminación: borra bóveda e intentos de la persona y la cadena sigue íntegra", async () => {
  // Datos de Héctor en la bóveda (por emit) y en antifraude.
  await audit.emit({ tramiteId: "prueba-lopdp", tipo: "prueba.lopdp", actor: "sistema", datosPersonales: { cedula: CEDULA, nombre: "Héctor Sintético" } });
  await antifraude.evaluar({ accion: "otp", ip: "10.9.9.9", cedula: CEDULA });
  assert.ok((await db.select().from(boveda).where(deTitular)).length >= 2);

  const { id } = await registrarSolicitud({ cedula: CEDULA, correo: "hector@demo.ec", tipo: "eliminacion", detalle: "Borren mis datos, por favor" });
  const vista = (await listarSolicitudes("p-auditor1")).find((s) => s.id === id);
  assert.equal(vista?.correo, "hector@demo.ec", "el auditor ve el contacto descifrado");
  assert.ok((vista?.datosEnBoveda.cedula ?? 0) >= 1);

  const r = await resolverSolicitud(id, { decision: "atendida", nota: "Identidad verificada en ventanilla" }, "p-auditor1");
  assert.ok(r.borrados.boveda >= 2);
  assert.ok(r.borrados.intentos >= 1);
  assert.equal((await db.select().from(boveda).where(deTitular)).length, 0);

  const v = await verificarBitacora();
  assert.equal(v.integra, true, "borrar de la bóveda no rompe la cadena");
});

test("una solicitud resuelta no se puede resolver otra vez", async () => {
  const { id } = await registrarSolicitud({ cedula: CEDULA, correo: "hector@demo.ec", tipo: "rectificacion", detalle: "Mi correo cambió" });
  await resolverSolicitud(id, { decision: "rechazada", nota: "No se pudo verificar la identidad" }, "p-auditor1");
  await assert.rejects(resolverSolicitud(id, { decision: "atendida", nota: "Otra vez" }, "p-auditor1"), /ya fue resuelta/);
});
