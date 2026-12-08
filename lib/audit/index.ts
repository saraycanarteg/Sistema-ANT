import type { PuertoAudit } from "@/lib/contracts";
import { conectar } from "@/lib/servicios";
import { registrar } from "./bitacora";

// Puerto público (dueño: Kenned). Firma congelada en lib/contracts/puertos.ts.
// emit sanea lo que reciba, cifra los datos personales en la bóveda, encadena el evento
// con SHA-256 y nunca lanza: si algo falla, se cuenta y se ve en /api/auditoria/verificar.
// Con servicios separados, si auditoría no responde el evento espera en cola y se reintenta.
export const audit: PuertoAudit = conectar(
  "audit",
  { emit: registrar },
  { timeoutMs: 3000, siNoResponde: { emit: "encolar" } },
);
