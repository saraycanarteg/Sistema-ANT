import { conErrores, ok } from "@/lib/contracts/http";
import { identity } from "@/lib/identity";
import { listarOutbox } from "@/lib/integracion";

export const GET = conErrores(async (req) => {
  await identity.requireSession(req, ["supervisor", "auditor"]);
  return ok({ items: await listarOutbox() });
});
