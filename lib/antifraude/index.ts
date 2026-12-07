import type { PuertoAntifraude } from "@/lib/contracts";
import { evaluarIntento } from "./motor";

// Puerto público (dueño: Kenned). Firma congelada en lib/contracts/puertos.ts.
// Registra el intento, aplica los umbrales de lib/antifraude/reglas.ts y, si se supera
// alguno, crea una alerta para revisión humana y devuelve permitido: false.
export const antifraude: PuertoAntifraude = {
  evaluar: evaluarIntento,
};
