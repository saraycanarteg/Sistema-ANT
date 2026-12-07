import type { PuertoAntifraude } from "@/lib/contracts";

// STUB de Fase 0 (dueño: Kenned). Sus tablas van en lib/audit/schema.ts (esquema auditoria).
export const antifraude: PuertoAntifraude = {
  async evaluar() {
    return { permitido: true };
  },
};
