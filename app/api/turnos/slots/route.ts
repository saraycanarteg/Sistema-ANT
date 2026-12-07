import { conErrores, ok } from "@/lib/contracts/http";
import { identity } from "@/lib/identity";
import { listarSlots, SlotsQuerySchema } from "@/lib/turnos/service";

export const GET = conErrores(async (req) => {
  await identity.requireSession(req, ["ciudadano"]);
  const input = SlotsQuerySchema.parse(Object.fromEntries(new URL(req.url).searchParams));
  return ok(await listarSlots(input));
});
