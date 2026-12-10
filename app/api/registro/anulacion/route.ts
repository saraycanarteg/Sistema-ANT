import { ErrorDominio } from "@/lib/contracts";
import { conErrores, ok } from "@/lib/contracts/http";
import { identity } from "@/lib/identity";
import { AnulacionSchema, anularMatricula } from "@/lib/registro/service";

export const POST = conErrores(async (req) => {
  const sesion = await identity.requireSession(req, ["supervisor"]);
  if (!sesion.mfa) {
    throw new ErrorDominio("ACCESO_DENEGADO", "La anulación requiere autenticación MFA");
  }
  const body = await req.json().catch(() => null);
  const input = AnulacionSchema.parse(body);
  return ok(await anularMatricula(input.tramiteId, sesion.usuarioId, input.motivo));
});
