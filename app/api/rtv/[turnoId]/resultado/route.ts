import { conErrores, ok } from "@/lib/contracts/http";
import { identity } from "@/lib/identity";
import { recibirResultadoRtv } from "@/lib/rtv/service";

export const POST = conErrores(
  async (req, ctx: { params: Promise<{ turnoId: string }> }) => {
    const sesion = await identity.requireSession(req, ["rtv"]);
    const { turnoId } = await ctx.params;
    const resultado = await recibirResultadoRtv(turnoId, sesion.usuarioId);
    return ok(resultado);
  },
);
