import { conErrores, ok } from "@/lib/contracts/http";
import { identity } from "@/lib/identity";
import { autorizarTurno, getTurno } from "@/lib/turnos/service";

export const GET = conErrores(
  async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
    const sesion = await identity.requireSession(req, ["ciudadano", "rtv", "ventanilla", "supervisor", "auditor"]);
    const { id } = await ctx.params;
    if (sesion.roles.includes("ciudadano")) await autorizarTurno(id, sesion.cedula);
    return ok(await getTurno(id));
  },
);
