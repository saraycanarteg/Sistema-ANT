import { conErrores, ok } from "@/lib/contracts/http";
import { identity } from "@/lib/identity";
import { actualizarCapacidad, CapacidadSchema } from "@/lib/turnos/service";

export const PATCH = conErrores(async (req) => {
  const sesion = await identity.requireSession(req, ["supervisor"]);
  const body = await req.json().catch(() => null);
  const input = CapacidadSchema.parse(body);
  return ok(await actualizarCapacidad(input, sesion.usuarioId));
});
