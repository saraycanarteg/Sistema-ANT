import { conErrores, ok } from "@/lib/contracts/http";
import { identity } from "@/lib/identity";
import { autorizarTurno, reprogramar, ReprogramarSchema } from "@/lib/turnos/service";

export const POST = conErrores(
  async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
    const sesion = await identity.requireSession(req, ["ciudadano"]);
    const { id } = await ctx.params;
    await autorizarTurno(id, sesion.cedula);
    const body = await req.json().catch(() => null);
    const { slotId } = ReprogramarSchema.parse(body);
    return ok(await reprogramar(id, slotId, sesion.usuarioId));
  },
);
