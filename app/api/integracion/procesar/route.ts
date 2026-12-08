import { conErrores, ok } from "@/lib/contracts/http";
import { identity } from "@/lib/identity";
import { procesarPendientes } from "@/lib/integracion";

export const POST = conErrores(async (req) => {
  const sesion = await identity.requireSession(req, ["supervisor"]);
  return ok({ procesados: await procesarPendientes(sesion.usuarioId) });
});
