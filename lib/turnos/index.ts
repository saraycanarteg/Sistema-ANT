import type { PuertoTurnos } from "@/lib/contracts";

// STUB de Fase 0 (dueño: Alexander).
export const turnos: PuertoTurnos = {
  async consumirQR() {
    return { turnoId: "turno-demo-1", tramiteId: "tramite-1" };
  },
  async listarDelDia() {
    return [];
  },
};
