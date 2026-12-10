import { conErrores, ok } from "@/lib/contracts/http";
import { identity } from "@/lib/identity";
import { listarPersonal } from "@/lib/identity/service";

// Solo supervisor: cuentas del personal con su estado, para suspender o cerrar sesiones.
export const GET = conErrores(async (req) => {
  await identity.requireSession(req, ["supervisor"]);
  return ok(await listarPersonal());
});
