import { ErrorDominio } from "@/lib/contracts";
import { conErrores, ok } from "@/lib/contracts/http";
import { RevisarExcepcionSchema, revisarExcepcionAuditor } from "@/lib/excepciones/service";
import { identity } from "@/lib/identity";

export const POST = conErrores(
  async (req, ctx: { params: Promise<{ id: string }> }) => {
    const sesion = await identity.requireSession(req, ["auditor"]);
    const { id } = await ctx.params;
    const body = await req.json().catch(() => {
      throw new ErrorDominio("VALIDACION_INVALIDA", "Cuerpo JSON inválido");
    });
    const { observacion } = RevisarExcepcionSchema.parse(body);
    const revisada = await revisarExcepcionAuditor(id, sesion.usuarioId, observacion);
    return ok(revisada);
  },
);
