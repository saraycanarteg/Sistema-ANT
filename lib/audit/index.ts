import type { PuertoAudit } from "@/lib/contracts";
import { registrar } from "./bitacora";

// Puerto público (dueño: Kenned). Firma congelada en lib/contracts/puertos.ts.
// emit sanea lo que reciba, cifra los datos personales en la bóveda, encadena el evento
// con SHA-256 y nunca lanza: si algo falla, se cuenta y se ve en /api/auditoria/verificar.
export const audit: PuertoAudit = {
  emit: registrar,
};
