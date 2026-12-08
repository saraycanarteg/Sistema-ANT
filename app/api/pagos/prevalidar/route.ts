import { conErrores, ok } from "@/lib/contracts/http";
import { identity } from "@/lib/identity";
import { pagos, verificarAcceso } from "@/lib/pagos";
import { ConsultaPrevalidacion } from "@/lib/pagos/validacion";
export const GET = conErrores(async (req: Request) => {
  const sesion = await identity.requireSession(req);
  const { tramiteId } = ConsultaPrevalidacion.parse(Object.fromEntries(new URL(req.url).searchParams));
  await verificarAcceso(tramiteId, sesion);
  return ok(await pagos.prevalidar(tramiteId));
});
