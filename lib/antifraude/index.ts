import type { PuertoAntifraude } from "@/lib/contracts";
import { conectar } from "@/lib/servicios";
import { evaluarIntento } from "./motor";

// Puerto público (dueño: Kenned). Firma congelada en lib/contracts/puertos.ts.
// Registra el intento, aplica los umbrales de lib/antifraude/reglas.ts y, si se supera
// alguno, crea una alerta para revisión humana y devuelve permitido: false.
// Si auditoría no responde, falla abierta como el motor: es un freno, no la autorización.
export const antifraude: PuertoAntifraude = conectar(
  "antifraude",
  { evaluar: evaluarIntento },
  { timeoutMs: 2000, siNoResponde: { evaluar: () => Promise.resolve({ permitido: true }) } },
);
