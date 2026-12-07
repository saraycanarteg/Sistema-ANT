import type { PuertoRtv } from "@/lib/contracts";

// STUB de Fase 0 (dueño: Carlos).
export const rtv: PuertoRtv = {
  async resultadoDe(tramiteId) {
    return {
      turnoId: "turno-demo-1",
      tramiteId,
      resultado: "aprobada",
      defectos: [],
      operadorId: "p-rtv1",
      reRevision: false,
      en: new Date().toISOString(),
    };
  },
  async listarDelDia() {
    return [];
  },
};
