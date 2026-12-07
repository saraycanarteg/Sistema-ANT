import type { PuertoExcepciones } from "@/lib/contracts";

// STUB de Fase 0 (dueño: Carlos). Sus tablas van en lib/identity/schema.ts (esquema identidad).
export const excepciones: PuertoExcepciones = {
  async crear(i) {
    return {
      id: "excepcion-demo-1",
      tipo: i.tipo,
      tramiteId: i.tramiteId ?? null,
      motivo: i.motivo,
      solicitanteId: i.solicitanteId,
      aprobadores: [],
      estado: "pendiente",
      venceEn: new Date(Date.now() + 24 * 3_600_000).toISOString(),
    };
  },
  async estaAprobada() {
    return false;
  },
};
