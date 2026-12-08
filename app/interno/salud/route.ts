import { conErrores, ok } from "@/lib/contracts/http";
import { estadoCola, servicioActual } from "@/lib/servicios";

// Latido de este contenedor (healthcheck de docker compose y /api/salud). No consulta otros
// servicios ni la base: si dependiera de ellos, una caída ajena reiniciaría este también.
export const GET = conErrores(async () => {
  return ok({ servicio: servicioActual() ?? "monolito", cola: estadoCola() });
});
