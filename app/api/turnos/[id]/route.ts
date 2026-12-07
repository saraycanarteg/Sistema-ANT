import { conErrores, ok } from "@/lib/contracts/http";
import { identity } from "@/lib/identity";
import { getTurno } from "@/lib/turnos/service";

export const GET = conErrores(
  async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
    await identity.requireSession(req, ["ciudadano", "rtv", "ventanilla", "supervisor", "auditor"]);
    const { id } = await ctx.params;
    return ok(await getTurno(id));
  },
);
