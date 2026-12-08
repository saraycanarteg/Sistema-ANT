import { ErrorDominio } from "@/lib/contracts";
import { conErrores, ok } from "@/lib/contracts/http";
import { identity } from "@/lib/identity";
import { obtenerDetalle } from "@/lib/tramites";

export const GET = conErrores(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const sesion = await identity.requireSession(req, ["ciudadano", "rtv", "ventanilla", "supervisor", "auditor"]);
  const { id } = await ctx.params;
  const detalle = await obtenerDetalle(id);
  if (!detalle) throw new ErrorDominio("RECURSO_NO_ENCONTRADO", "Trámite no encontrado");
  if (sesion.roles.includes("ciudadano") && detalle.cedulaSolicitante !== sesion.cedula) {
    throw new ErrorDominio("ACCESO_DENEGADO", "Este trámite no es tuyo");
  }
  return ok(detalle);
});
