import { ErrorDominio } from "@/lib/contracts";
import { conErrores, ok } from "@/lib/contracts/http";
import { AprobarExcepcionSchema, resolverExcepcion } from "@/lib/excepciones/service";
import { identity } from "@/lib/identity";

export const POST = conErrores(
  async (req, ctx: { params: Promise<{ id: string }> }) => {
    const sesion = await identity.requireSession(req, ["supervisor"]);
    const { id } = await ctx.params;
    const raw = await req.text();
    let parsedBody: unknown = undefined;
    if (raw.trim().length > 0) {
      try {
        parsedBody = JSON.parse(raw);
      } catch {
        throw new ErrorDominio("VALIDACION_INVALIDA", "Cuerpo JSON inválido");
      }
    }
    const { decision } = AprobarExcepcionSchema.parse(parsedBody);
    const actualizada = await resolverExcepcion(id, sesion.usuarioId, decision);
    return ok(actualizada);
  },
);
