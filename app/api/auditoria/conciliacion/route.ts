import { z } from "zod";
import { ErrorDominio, hoyISO } from "@/lib/contracts";
import { conErrores, ok } from "@/lib/contracts/http";
import { conciliar } from "@/lib/conciliacion";
import { anulacionesDe } from "@/lib/conciliacion/anulacion";
import { fuentesSimuladas } from "@/lib/conciliacion/simulado";
import { identity } from "@/lib/identity";

const Consulta = z.object({
  fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida (AAAA-MM-DD)").optional(),
  simulado: z.enum(["1"]).optional(),
});

// Conciliación diaria de turnos, RTV, pagos y registro. Por defecto, el día de hoy().
// ?simulado=1 usa datos fijos mientras los demás módulos siguen en stub; solo con la
// bandera de demo (DEMO_FECHA definida), para que nunca se confunda con datos reales.
export const GET = conErrores(async (req) => {
  await identity.requireSession(req, ["auditor", "supervisor"]);
  const p = new URL(req.url).searchParams;
  const { fecha, simulado } = Consulta.parse({
    fecha: p.get("fecha") ?? undefined,
    simulado: p.get("simulado") ?? undefined,
  });
  if (simulado && !process.env.DEMO_FECHA) {
    throw new ErrorDominio("ACCESO_DENEGADO", "Los datos simulados solo están disponibles en modo demo");
  }
  if (simulado) return ok(await conciliar(fecha ?? hoyISO(), fuentesSimuladas));
  const c = await conciliar(fecha ?? hoyISO());
  return ok({ ...c, anulaciones: await anulacionesDe(c.diferencias) });
});
