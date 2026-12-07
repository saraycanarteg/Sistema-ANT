// Pruebas sin base de datos: saneo, claves y verificación de la cadena.
// node --env-file-if-exists=.env --import tsx --test lib/audit/pruebas/unidad.test.ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { CIUDADANOS } from "../../contracts/seed";
import { canonico, GENESIS, hashEvento, verificarCadena, type FilaEvento } from "../cadena";
import { cifrar, descifrar, refDe } from "../claves";
import { cedulaValida, claveSensible, sanear } from "../sanear";

test("todas las cédulas del seed pasan el dígito verificador", () => {
  for (const c of CIUDADANOS) assert.ok(cedulaValida(c.cedula), c.cedula);
});

test("números de 10 dígitos que no son cédulas no se tapan", () => {
  assert.equal(cedulaValida("0991234567"), false); // teléfono: tercer dígito 9
  assert.equal(cedulaValida("1700000018"), false); // verificador incorrecto
  assert.equal(cedulaValida("9900000019"), false); // provincia inexistente
});

test("los nombres de campo se comparan por palabra", () => {
  assert.ok(claveSensible("cedulaSolicitante"));
  assert.ok(claveSensible("propietario_id"));
  assert.ok(claveSensible("teléfono"));
  assert.equal(claveSensible("provincia"), false); // contiene "vin", pero no es la palabra
  assert.equal(claveSensible("estado"), false);
});

test("la referencia HMAC es determinista y depende del tipo", () => {
  assert.equal(refDe("cedula", "1700000019"), refDe("cedula", "1700000019"));
  assert.notEqual(refDe("cedula", "1700000019"), refDe("placa", "1700000019"));
  assert.match(refDe("placa", "PDA-1005"), /^[0-9a-f]{64}$/);
});

test("AES-GCM descifra y rechaza un texto movido a otra referencia", () => {
  const c = cifrar("Ana Demo", "ref-a");
  assert.equal(descifrar(c, "ref-a"), "Ana Demo");
  assert.throws(() => descifrar(c, "ref-b"));
});

test("sanear saca cédula y placa de datos, actor y textos libres, y lo marca", () => {
  const s = sanear({
    tramiteId: "t-1",
    actor: "1700000019",
    datos: { cedula: "1700000019", estado: "pagado", nota: "vehículo PDA-1005 de 1700000027", total: 42 },
    datosPersonales: { nombre: "Ana Demo" },
  });
  const texto = canonico(s.datos) + s.actor;
  for (const prohibido of ["1700000019", "1700000027", "PDA-1005", "Ana Demo"]) {
    assert.ok(!texto.includes(prohibido), `quedó en claro: ${prohibido}`);
  }
  assert.equal(s.datos.estado, "pagado");
  assert.equal(s.datos.total, 42);
  assert.deepEqual(s.datos._sanitizado, ["cedula", "nota", "actor"]);
  assert.ok((s.datos._boveda as Record<string, string>).nombre);
  // La cédula del campo y la del actor son la misma persona: una sola referencia.
  assert.equal(s.datos.cedula, s.actor);
  assert.equal(s.titularRef, refDe("cedula", "1700000019"));
});

test("un evento limpio no se marca como sanitizado", () => {
  const s = sanear({ tramiteId: "t-2", actor: "p-rtv1", datos: { estado: "rtv_aprobada" } });
  assert.equal(s.datos._sanitizado, undefined);
  assert.equal(s.boveda.length, 0);
});

test("el RUC de una sociedad no es dato personal; el de persona natural sí", () => {
  const s = sanear({ actor: "x", datos: { nota: "sociedad 1790000000001, natural 1700000019001" } });
  assert.ok(String(s.datos.nota).includes("1790000000001"));
  assert.ok(!String(s.datos.nota).includes("1700000019001"));
});

test("JSON canónico: el orden de las claves no cambia el texto", () => {
  assert.equal(canonico({ b: 1, a: { d: [1, { z: 1, y: 2 }], c: null } }), canonico({ a: { c: null, d: [1, { y: 2, z: 1 }] }, b: 1 }));
  assert.equal(canonico({ a: undefined, b: 2 }), '{"b":2}');
});

function cadenaDePrueba(n: number): FilaEvento[] {
  const filas: FilaEvento[] = [];
  let prev = GENESIS;
  for (let seq = 1; seq <= n; seq++) {
    const f = { seq, tramiteId: `t-${seq}`, tipo: "prueba", actor: "sistema", datos: canonico({ i: seq }), en: `2026-06-15T10:00:0${seq}.000Z`, prevHash: prev };
    const hash = hashEvento(f);
    filas.push({ ...f, hash });
    prev = hash;
  }
  return filas;
}

test("verificar: una cadena sana es íntegra y devuelve su cabeza", () => {
  const filas = cadenaDePrueba(5);
  const r = verificarCadena(filas);
  assert.equal(r.integra, true);
  assert.equal(r.total, 5);
  assert.deepEqual(r.cabeza, { seq: 5, hash: filas[4].hash });
});

test("verificar: detecta un evento alterado, borrado o con el enlace roto", () => {
  const alterada = cadenaDePrueba(5);
  alterada[2] = { ...alterada[2], datos: canonico({ i: 999 }) };
  assert.equal(verificarCadena(alterada).rotaEn, 3);

  const borrada = cadenaDePrueba(5).filter((f) => f.seq !== 2);
  assert.equal(verificarCadena(borrada).rotaEn, 3);

  // Alterar y recalcular el propio hash no basta: el siguiente ya no apunta a él.
  const recalculada = cadenaDePrueba(5);
  const { hash: _h, ...sinHash } = { ...recalculada[1], actor: "intruso" };
  void _h;
  recalculada[1] = { ...sinHash, hash: hashEvento(sinHash) };
  const r = verificarCadena(recalculada);
  assert.equal(r.integra, false);
  assert.equal(r.rotaEn, 3);
});
