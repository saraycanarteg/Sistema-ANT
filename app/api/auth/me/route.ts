import { conErrores, ok } from "@/lib/contracts/http";
import { identity } from "@/lib/identity";

export const GET = conErrores(async (req) => {
  const sesion = await identity.requireSession(req);
  return ok(sesion);
});
