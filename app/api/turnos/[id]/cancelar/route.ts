import { conErrores, ok } from "@/lib/contracts/http";
import { identity } from "@/lib/identity";
import { autorizarTurno, cancelar } from "@/lib/turnos/service";

export const POST = conErrores(
  async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
    const sesion = await identity.requireSession(req, ["ciudadano"]);
    const { id } = await ctx.params;
    await autorizarTurno(id, sesion.cedula);
    return ok(await cancelar(id, sesion.usuarioId));
  },
);
