import { conErrores, ok } from "@/lib/contracts/http";
import { identity } from "@/lib/identity";
import { historicoPorPlaca } from "@/lib/registro/service";

export const GET = conErrores(async (req: Request, ctx: { params: Promise<{ placa: string }> }) => {
  await identity.requireSession(req, ["ventanilla", "supervisor", "auditor"]);
  const { placa } = await ctx.params;
  return ok({ items: await historicoPorPlaca(decodeURIComponent(placa).toUpperCase()) });
});
