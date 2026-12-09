import { MUNICIPIOS } from "@/lib/contracts/municipios";
import type { Fuente, ItemPrevalidacion, Vehiculo } from "@/lib/contracts";

export const FUENTES = ["SRI", "ANT", "MUNICIPIO", "PREFECTURA", "CRTV"] as const satisfies readonly Fuente[];

// Valores sintéticos: no constituyen tarifas oficiales. Se cargan con el seed común.
export function obligacionesDemo(v: Vehiculo): ItemPrevalidacion[] {
  const municipio = MUNICIPIOS[v.municipioId];
  const item = (concepto: ItemPrevalidacion["concepto"], fuente: Fuente, valorUsd: number, detalle: string, entidad: string): ItemPrevalidacion => ({
    concepto, fuente, valorUsd, detalle, entidad, estado: valorUsd > 0 ? "pendiente" : "ok",
  });
  const bloqueo = v.placa === "PDC-3007";
  const especial = v.placa === "PDD-4008";
  const multa = v.placa === "PDB-2003";
  return [
    item("impuesto", "SRI", especial ? 0 : 120, "Impuesto vehicular del período (demo)", "SRI"),
    item("sppat", "SRI", 19, "Tasa SPPAT (demo)", "SRI"),
    item("multa", "ANT", multa ? 60 : 0, multa ? "Multa de tránsito pendiente (demo)" : "Sin multas ANT", "ANT"),
    { ...item("bloqueo", "ANT", 0, bloqueo ? "Bloqueo administrativo de matriculación (demo)" : "Sin bloqueos", "ANT"),
      estado: bloqueo ? "pendiente" : "ok", ...(bloqueo ? { siguientePaso: "Solicitar la regularización del bloqueo en la ANT antes de continuar." } : {}) },
    item("tasa_municipal", "MUNICIPIO", municipio.tasas.some(t => t.fuente === "MUNICIPIO") ? 30 : 0, "Tasa cantonal de matriculación (demo)", municipio.entidadTransito),
    item("tasa_prefectura", "PREFECTURA", especial ? 15 : 0, especial ? "Tasa de vialidad pendiente (demo)" : "Sin deuda provincial", "Prefectura"),
    item("tasa_rtv", "CRTV", !v.exento && municipio.tasas.some(t => t.fuente === "CRTV") ? 28 : 0, v.exento ? "Exento de RTV" : "Tasa de revisión técnica (demo)", municipio.entidadTransito),
    item("rtv_vigente", "CRTV", 0, v.exento ? "Vehículo exento de RTV" : "Requiere revisión técnica para este trámite", municipio.entidadTransito),
  ];
}
