import { z } from "zod";
import { conErrores, ok } from "@/lib/contracts/http";
import { identity } from "@/lib/identity";
import { resolverSolicitud } from "@/lib/privacidad";

const Params = z.object({ id: z.string().regex(/^lopdp-[0-9a-f-]{36}$/, "Id de solicitud inválido") });
const Cuerpo = z.object({
  decision: z.enum(["atendida", "rechazada"]),
  nota: z.string().trim().min(5, "Explica la resolución (mínimo 5 caracteres)").max(500),
});

// Solo auditor. "atendida" en una eliminación borra de la bóveda los datos de esa persona.
export const POST = conErrores(async (req, ctx: RouteContext<"/api/privacidad/solicitudes/[id]/resolver">) => {
  const sesion = await identity.requireSession(req, ["auditor"]);
  const { id } = Params.parse(await ctx.params);
  const cuerpo = Cuerpo.parse(await req.json().catch(() => null));
  return ok(await resolverSolicitud(id, cuerpo, sesion.usuarioId));
});
