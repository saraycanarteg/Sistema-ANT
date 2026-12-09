import { createHash } from "node:crypto";
import { MUNICIPIOS, mesAsignadoDe } from "@/lib/contracts/municipios";
import { fechaISO } from "@/lib/contracts/fecha";
import type { Calendario, ItemPrevalidacion, Prevalidacion, Vehiculo } from "@/lib/contracts";

export function calcularCalendario(v: Vehiculo, fecha: Date): Calendario {
  const municipio = MUNICIPIOS[v.municipioId];
  const mesAsignado = mesAsignadoDe(v.placa);
  const mes = fecha.getMonth() + 1;
  const prorroga = municipio.prorrogas.filter(p => p.digito === Number(v.placa.at(-1)) && p.vigenteHasta >= fechaISO(fecha)).sort((a, b) => b.vigenteHasta.localeCompare(a.vigenteHasta))[0];
  const situacion = mes === mesAsignado || (mes > mesAsignado && prorroga) ? "en_mes" : mes < mesAsignado ? "adelantado" : "atrasado";
  return { placa: v.placa, mesAsignado, situacion, multaRezagoUsd: situacion === "atrasado" ? municipio.multaRezagoUsd : 0, ...(prorroga ? { prorrogaHasta: prorroga.vigenteHasta } : {}) };
}

export const cobrables = (items: ItemPrevalidacion[]) => items.filter(i => i.estado === "pendiente" && i.concepto !== "bloqueo" && i.concepto !== "rtv_vigente" && i.valorUsd >= 0);
export const totalCentavos = (items: ItemPrevalidacion[]) => cobrables(items).reduce((total, i) => total + Math.round(i.valorUsd * 100), 0);
export function resumir(tramiteId: string, v: Vehiculo, items: ItemPrevalidacion[], fecha: Date): Prevalidacion {
  return {
    tramiteId, items, totalUsd: totalCentavos(items) / 100,
    hayBloqueo: items.some(i => i.concepto === "bloqueo" && i.estado === "pendiente"),
    haySinRespuesta: items.some(i => i.estado === "sin_respuesta"), requiereRtv: !v.exento, consultadoEn: fecha.toISOString()
  };
}

// Canonización recursiva para que el orden de las claves JSONB no cambie el hash.

function canonico(valor: unknown): string {
  if (Array.isArray(valor)) {
    return `[${valor.map(canonico).join(",")}]`;
  }

  if (valor !== null && typeof valor === "object") {
    const obj = valor as Record<string, unknown>;

    const claves = Object.keys(obj)
      .filter(k => obj[k] !== undefined)
      .sort((a, b) => {
        if (a < b) return -1;
        if (a > b) return 1;
        return 0;
      });

    return `{${claves
      .map(k => `${JSON.stringify(k)}:${canonico(obj[k])}`)
      .join(",")}}`;
  }

  return JSON.stringify(valor) ?? "null";
}

export const hashOrden = (orden: { id: string; tramiteId: string; items: ItemPrevalidacion[]; totalCentavos: number; creadaEn: string }) => createHash("sha256").update(canonico({ id: orden.id, tramiteId: orden.tramiteId, items: orden.items, totalCentavos: orden.totalCentavos, creadaEn: orden.creadaEn })).digest("hex");
