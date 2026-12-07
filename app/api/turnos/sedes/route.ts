import { ErrorDominio } from "@/lib/contracts";
import { conErrores, ok } from "@/lib/contracts/http";
import { listarSedes } from "@/lib/turnos/service";

export const GET = conErrores(async (req) => {
  const tramiteId = new URL(req.url).searchParams.get("tramiteId");
  if (!tramiteId) throw new ErrorDominio("VALIDACION_INVALIDA", "tramiteId requerido");
  return ok(await listarSedes(tramiteId));
});
