#!/usr/bin/env node
// Verificador externo e independiente de la bitácora ANT.
// No importa nada del proyecto: solo Node y el JSON de GET /api/auditoria/exportar.
//
//   node lib/audit/verificador-externo.mjs bitacora.json [hashCabezaEsperado]
//
// Si pasas el hash de la cabeza que guardaste antes (p. ej. impreso en un acta),
// también detecta que alguien borró eventos del final de la cadena.

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

const GENESIS = "0".repeat(64);

// JSON canónico: claves ordenadas en todos los niveles, sin espacios, sin undefined.
function canonico(v) {
  if (v === null || typeof v !== "object") return JSON.stringify(v) ?? "null";
  if (Array.isArray(v)) return `[${v.map(canonico).join(",")}]`;
  const claves = Object.keys(v).filter((k) => v[k] !== undefined).sort((a, b) => Number(a > b) - Number(a < b));
  return `{${claves.map((k) => `${JSON.stringify(k)}:${canonico(v[k])}`).join(",")}}`;
}

const sha256 = (texto) => createHash("sha256").update(texto, "utf8").digest("hex");

const [archivo, cabezaEsperada] = process.argv.slice(2);
if (!archivo) {
  console.error("Uso: node verificador-externo.mjs bitacora.json [hashCabezaEsperado]");
  process.exit(2);
}

// Quita el BOM que agregan algunos editores de Windows al guardar el archivo.
const { eventos } = JSON.parse(readFileSync(archivo, "utf8").replace(/^﻿/, ""));
const ordenados = [...eventos].sort((a, b) => a.seq - b.seq);

let prev = GENESIS;
for (let i = 0; i < ordenados.length; i++) {
  const e = ordenados[i];
  const fallar = (motivo) => {
    console.log(`ROTA en el evento ${e.seq}: ${motivo}`);
    process.exit(1);
  };
  if (e.seq !== i + 1) fallar(`se esperaba el seq ${i + 1}`);
  if (e.prevHash !== prev) fallar("no apunta al hash del evento anterior");
  const contenido = canonico({
    seq: e.seq,
    tramiteId: e.tramiteId,
    tipo: e.tipo,
    actor: e.actor,
    datos: JSON.parse(e.datos),
    en: e.en,
    prevHash: e.prevHash,
  });
  if (sha256(contenido) !== e.hash) fallar("su contenido fue alterado");
  prev = e.hash;
}

const cabeza = ordenados.at(-1);
if (cabezaEsperada && cabeza?.hash !== cabezaEsperada) {
  console.log(`ROTA: la cabeza (${cabeza?.seq}, ${cabeza?.hash}) no es la esperada; faltan eventos al final`);
  process.exit(1);
}
console.log(`ÍNTEGRA: ${ordenados.length} eventos. Cabeza: seq ${cabeza?.seq ?? 0}, hash ${cabeza?.hash ?? GENESIS}`);
