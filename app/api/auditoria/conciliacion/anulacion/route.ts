import { z } from "zod";
import { conErrores, ok } from "@/lib/contracts/http";
import { abrirAnulacion, TIPOS_ANULABLES } from "@/lib/conciliacion/anulacion";
import { identity } from "@/lib/identity";

const Cuerpo = z.object({
  fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Fecha inválida (AAAA-MM-DD)"),
  tramiteId: z.string().trim().min(1).max(64),
  tipo: z.enum(TIPOS_ANULABLES as unknown as [string, ...string[]]),
});

// Abre un ticket de anulación (excepción con doble aprobación) para una diferencia crítica
// de la conciliación con datos reales. Solo auditor o supervisor; el servidor vuelve a
// conciliar el día y rechaza diferencias que no existan.
export const POST = conErrores(async (req) => {
  const sesion = await identity.requireSession(req, ["auditor", "supervisor"]);
  const cuerpo = Cuerpo.parse(await req.json().catch(() => null));
  const r = await abrirAnulacion(
    { fecha: cuerpo.fecha, tramiteId: cuerpo.tramiteId, tipo: cuerpo.tipo as (typeof TIPOS_ANULABLES)[number] },
    sesion.usuarioId,
  );
  return ok(r, r.yaExistia ? 200 : 201);
});
