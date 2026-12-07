import { conErrores, ok } from "@/lib/contracts/http";
import { verificarBitacora } from "@/lib/audit/bitacora";
import { identity } from "@/lib/identity";

// Recalcula toda la cadena: dice si está íntegra o en qué evento se rompe, con la
// cabeza (último seq y hash), el total y cuántos emit fallaron desde que arrancó el proceso.
export const GET = conErrores(async (req) => {
  await identity.requireSession(req, ["auditor", "supervisor"]);
  return ok(await verificarBitacora());
});
