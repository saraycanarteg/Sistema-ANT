import { conErrores, ipDe, ok } from "@/lib/contracts/http";
import { identity } from "@/lib/identity";
import { pagarOrden } from "@/lib/pagos";
import { cuerpo, Id, Pago } from "@/lib/pagos/validacion";
export const POST = conErrores(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const sesion = await identity.requireSession(req, ["ciudadano"]);
  const id = Id.parse((await ctx.params).id);
  const { optIn } = Pago.parse(await cuerpo(req, true));
  return ok(await pagarOrden(id, sesion, ipDe(req), req.headers.get("x-device-id") ?? undefined, optIn));
});
