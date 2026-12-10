import { conErrores, ok } from "@/lib/contracts/http";
import { identity } from "@/lib/identity";
import { CierreSchema, cerrarMatricula } from "@/lib/registro/service";

export const POST = conErrores(async (req) => {
  const sesion = await identity.requireSession(req, ["ventanilla", "supervisor"]);
  const body = await req.json().catch(() => null);
  const input = CierreSchema.parse(body);
  return ok(await cerrarMatricula(input.tramiteId, sesion.usuarioId, input.token));
});
