import { conErrores, ok } from "@/lib/contracts/http";
import { identity } from "@/lib/identity";
import { crearOrden } from "@/lib/pagos";
import { CrearOrden, cuerpo } from "@/lib/pagos/validacion";
export const POST = conErrores(async (req: Request) => {
  const sesion = await identity.requireSession(req, ["ciudadano"]);
  const { tramiteId } = CrearOrden.parse(await cuerpo(req));
  return ok(await crearOrden(tramiteId, sesion));
});
