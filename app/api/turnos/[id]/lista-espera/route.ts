import { conErrores, ok } from "@/lib/contracts/http";
import { identity } from "@/lib/identity";
import { autorizarTramite, listarEspera, ListaEsperaSchema } from "@/lib/turnos/service";

export const POST = conErrores(
  async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
    const sesion = await identity.requireSession(req, ["ciudadano"]);
    const { id } = await ctx.params;
    await autorizarTramite(id, sesion.cedula);
    const body = await req.json().catch(() => null);
    const input = ListaEsperaSchema.parse(body);
    return ok(await listarEspera(id, input, sesion.usuarioId));
  },
);
