import { conErrores, ok } from "@/lib/contracts/http";
import { identity } from "@/lib/identity";
import { listarMisTramites } from "@/lib/tramites";

export const GET = conErrores(async (req) => {
  const sesion = await identity.requireSession(req, ["ciudadano"]);
  return ok(await listarMisTramites(sesion.cedula));
});
