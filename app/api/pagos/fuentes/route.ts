import { conErrores, ok } from "@/lib/contracts/http";
import { identity } from "@/lib/identity";
import { configurarFuente } from "@/lib/pagos";
import { ConfigurarFuente, cuerpo } from "@/lib/pagos/validacion";
export const POST = conErrores(async (req: Request) => {
  const sesion = await identity.requireSession(req, ["supervisor"]);
  const { fuente, caida, latenciaMs } = ConfigurarFuente.parse(await cuerpo(req));
  return ok(await configurarFuente(fuente, caida, sesion.usuarioId, latenciaMs));
});
