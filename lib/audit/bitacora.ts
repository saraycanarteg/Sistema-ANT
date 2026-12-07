import { asc, desc, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { hoy } from "@/lib/contracts";
import type { EventoAuditoria } from "@/lib/contracts";
import { canonico, GENESIS, hashEvento, verificarCadena, type FilaEvento } from "./cadena";
import { cifrar } from "./claves";
import { sanear } from "./sanear";
import { boveda, eventos } from "./schema";

// Implementación interna de la bitácora. Los demás módulos solo usan audit.emit
// (lib/audit/index.ts); las rutas de /api/auditoria usan además estas funciones.

export interface EntradaEmit {
  tramiteId?: string;
  tipo: string;
  actor: string;
  datos?: Record<string, unknown>;
  datosPersonales?: Record<string, unknown>;
}

// Contador de emit que fallaron. Vive en memoria del proceso (sobrevive a la recarga
// en caliente de next dev); si la base cae no hay dónde más guardarlo.
const g = globalThis as unknown as { __auditFallidos?: { total: number; ultimoEn: string | null } };
const fallidos = (g.__auditFallidos ??= { total: 0, ultimoEn: null });

// Candado global de la cadena. Toda inserción lo toma dentro de su transacción, así dos
// emit simultáneos nunca leen el mismo "último hash" (la cadena no se bifurca). Se libera
// solo al terminar la transacción, también si falla.
const CANDADO = sql`select pg_advisory_xact_lock(hashtext('auditoria.eventos'))`;

export async function registrar(e: EntradaEmit): Promise<void> {
  try {
    // 1) Fuera del candado: sanear, cifrar y fijar la fecha. Es lo más caro.
    const s = sanear(e);
    const en = hoy().toISOString();
    const datos = canonico(s.datos);
    const filasBoveda = s.boveda.map((d) => ({
      ref: d.ref,
      tipo: d.tipo,
      cifrado: cifrar(d.valor, d.ref),
      titularRef: d.tipo === "cedula" ? null : s.titularRef,
      creadoEn: en,
    }));

    // 2) La bóveda va en su propia sentencia, ANTES de la transacción de la cadena. Si
    //    fuera dentro, dos emit con el mismo dato podrían bloquearse mutuamente: uno
    //    retiene la fila nueva de la bóveda y espera el candado; el otro, al revés.
    //    Si luego falla la cadena, queda un dato cifrado sin evento: inofensivo.
    if (filasBoveda.length) await db.insert(boveda).values(filasBoveda).onConflictDoNothing();

    // 3) Transacción corta: candado, último eslabón e inserción.
    await db.transaction(async (tx) => {
      await tx.execute(CANDADO);
      const [ultimo] = await tx
        .select({ seq: eventos.seq, hash: eventos.hash })
        .from(eventos)
        .orderBy(desc(eventos.seq))
        .limit(1);
      const fila: Omit<FilaEvento, "hash"> = {
        seq: (ultimo?.seq ?? 0) + 1,
        tramiteId: s.tramiteId,
        tipo: e.tipo,
        actor: s.actor,
        datos,
        en,
        prevHash: ultimo?.hash ?? GENESIS,
      };
      await tx.insert(eventos).values({ ...fila, hash: hashEvento(fila) });
    });
  } catch (err) {
    // emit nunca rompe el flujo de quien lo llama. Se cuenta y se informa en
    // /api/auditoria/verificar. Nunca se imprimen `datos` ni datos personales.
    fallidos.total += 1;
    fallidos.ultimoEn = hoy().toISOString();
    console.error(`[audit] emit falló (tipo=${e.tipo}): ${err instanceof Error ? err.message : "error desconocido"}`);
  }
}

export const emitFallidos = () => fallidos.total;

const aEvento =(f: FilaEvento): EventoAuditoria => ({
  seq: f.seq,
  tramiteId: f.tramiteId,
  tipo: f.tipo,
  actor: f.actor,
  datos: JSON.parse(f.datos) as Record<string, unknown>,
  prevHash: f.prevHash,
  hash: f.hash,
  en: f.en,
});

const todas = () => db.select().from(eventos).orderBy(asc(eventos.seq));

export async function verificarBitacora() {
  const resultado = verificarCadena(await todas());
  return { ...resultado, emitFallidos: fallidos.total, ultimoFalloEn: fallidos.ultimoEn };
}

export async function exportarBitacora() {
  const filas = await todas();
  const { integra, total, cabeza } = verificarCadena(filas);
  return {
    formato: "ant-bitacora/v1",
    generadoEn: hoy().toISOString(),
    algoritmo: {
      hash: "sha256",
      contenido: "JSON canónico de {seq, tramiteId, tipo, actor, datos, en, prevHash}",
      canonico: "claves ordenadas en todos los niveles, sin espacios, sin undefined",
      genesis: GENESIS,
    },
    total,
    cabeza,
    integraAlExportar: integra,
    // `datos` va como texto exacto: un verificador externo lo hashea tal cual.
    eventos: filas,
  };
}

export async function listarEventos(tramiteId?: string, limite = 200) {
  const consulta = db.select().from(eventos);
  const filas = tramiteId
    ? await consulta.where(eq(eventos.tramiteId, tramiteId)).orderBy(asc(eventos.seq))
    : await consulta.orderBy(desc(eventos.seq)).limit(limite);
  return filas.map(aEvento);
}
