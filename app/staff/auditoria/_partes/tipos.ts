// Formas que devuelven las rutas de /api/auditoria. Solo tipos: la página no importa
// lib/db ni el código del servidor.
export type { Alerta, EventoAuditoria } from "@/lib/contracts";
export type { Conciliacion, Diferencia, TipoDiferencia } from "@/lib/conciliacion";

export interface Verificacion {
  integra: boolean;
  total: number;
  cabeza: { seq: number; hash: string } | null;
  rotaEn?: number;
  motivo?: string;
  emitFallidos: number;
  ultimoFalloEn: string | null;
}

export interface RespuestaAlertas {
  alertas: import("@/lib/contracts").Alerta[];
  fallosAntifraude: number;
}

export const corto = (hash: string) => `${hash.slice(0, 10)}…${hash.slice(-6)}`;
