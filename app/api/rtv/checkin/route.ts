import { conErrores, ok } from "@/lib/contracts/http";
import { identity } from "@/lib/identity";
import { checkinRtv, CheckinRtvSchema } from "@/lib/rtv/service";

export const POST = conErrores(async (req) => {
  const sesion = await identity.requireSession(req, ["rtv"]);
  const body = await req.json().catch(() => null);
  const input = CheckinRtvSchema.parse(body);
  const atencion = await checkinRtv(input, sesion.usuarioId);
  return ok(atencion, 201);
});
