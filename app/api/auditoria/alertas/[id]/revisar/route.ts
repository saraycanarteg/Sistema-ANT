import { z } from "zod";
import { conErrores, ok } from "@/lib/contracts/http";
import { revisarAlerta } from "@/lib/antifraude/alertas";
import { identity } from "@/lib/identity";

const Params = z.object({ id: z.string().regex(/^alr-[0-9a-f-]{36}$/, "Id de alerta inválido") });

// Una persona revisa la alerta: queda marcada con quién y cuándo, y deja evento en la bitácora.
export const POST = conErrores(async (req, ctx: RouteContext<"/api/auditoria/alertas/[id]/revisar">) => {
  const sesion = await identity.requireSession(req, ["auditor", "supervisor"]);
  const { id } = Params.parse(await ctx.params);
  return ok(await revisarAlerta(id, sesion.usuarioId));
});
