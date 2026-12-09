import { createHash } from "node:crypto";

// Reglas de la cadena de hashes. Funciones puras: las usan emit, la API de verificación
// y sirven de referencia para el verificador externo (lib/audit/verificador-externo.mjs).

export const GENESIS = "0".repeat(64);

// JSON canónico: claves ordenadas en todos los niveles, sin espacios y sin `undefined`.
// El mismo evento produce siempre el mismo texto, en cualquier máquina o lenguaje.
// Orden por unidades de código UTF-16: el mismo que sort() sin argumentos, explícito
// para que no dependa del idioma (localeCompare cambiaría los hashes).
const porCodigo = (a: string, b: string) => Number(a > b) - Number(a < b);

export function canonico(v: unknown): string {
  if (v === null || typeof v !== "object") {
    const s = JSON.stringify(v);
    return s === undefined ? "null" : s;
  }
  if (Array.isArray(v)) return `[${v.map(canonico).join(",")}]`;
  const obj = v as Record<string, unknown>;
  const partes = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort(porCodigo)
    .map((k) => `${JSON.stringify(k)}:${canonico(obj[k])}`);
  return `{${partes.join(",")}}`;
}

export interface FilaEvento {
  seq: number;
  tramiteId: string | null;
  tipo: string;
  actor: string;
  datos: string; // JSON canónico tal como se guardó
  en: string;
  prevHash: string;
  hash: string;
}

// hash = SHA-256 del JSON canónico de {seq, tramiteId, tipo, actor, datos, en, prevHash}.
export function hashEvento(e: Omit<FilaEvento, "hash">): string {
  const contenido = canonico({
    seq: e.seq,
    tramiteId: e.tramiteId,
    tipo: e.tipo,
    actor: e.actor,
    datos: JSON.parse(e.datos),
    en: e.en,
    prevHash: e.prevHash,
  });
  return createHash("sha256").update(contenido, "utf8").digest("hex");
}

export interface ResultadoVerificacion {
  integra: boolean;
  total: number;
  cabeza: { seq: number; hash: string } | null; // último eslabón: compáralo con uno guardado
  rotaEn?: number; // seq del primer evento que no cuadra
  motivo?: string;
}

// Recorre la cadena en orden y se detiene en el primer eslabón roto. Detecta eventos
// alterados, borrados o insertados en medio. Un borrado al final solo se detecta
// comparando la cabeza con una copia previa: por eso se devuelve.
export function verificarCadena(filas: FilaEvento[]): ResultadoVerificacion {
  const ordenadas = [...filas].sort((a, b) => a.seq - b.seq);
  let prev = GENESIS;
  for (let i = 0; i < ordenadas.length; i++) {
    const e = ordenadas[i];
    const rota = (motivo: string): ResultadoVerificacion => ({
      integra: false,
      total: ordenadas.length,
      cabeza: cabezaDe(ordenadas),
      rotaEn: e.seq,
      motivo,
    });
    if (e.seq !== i + 1) return rota(`Se esperaba el evento ${i + 1} y aparece el ${e.seq}: falta o sobra un evento`);
    if (e.prevHash !== prev) return rota(`El evento ${e.seq} no apunta al hash del evento anterior`);
    let calculado: string;
    try {
      calculado = hashEvento(e);
    } catch {
      return rota(`El evento ${e.seq} tiene datos que no son JSON válido`);
    }
    if (calculado !== e.hash) return rota(`El contenido del evento ${e.seq} fue alterado: su hash no coincide`);
    prev = e.hash;
  }
  return { integra: true, total: ordenadas.length, cabeza: cabezaDe(ordenadas) };
}

const cabezaDe = (filas: FilaEvento[]) => {
  const ultima = filas.at(-1);
  return ultima ? { seq: ultima.seq, hash: ultima.hash } : null;
};
