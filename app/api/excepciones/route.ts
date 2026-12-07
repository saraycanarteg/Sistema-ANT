import { conErrores, ok } from "@/lib/contracts/http";
import {
  crearExcepcion,
  CrearExcepcionSchema,
  listarExcepciones,
} from "@/lib/excepciones/service";
import { identity } from "@/lib/identity";

export const GET = conErrores(async (req) => {
  await identity.requireSession(req, ["rtv", "ventanilla", "supervisor", "auditor"]);
  const items = await listarExcepciones();
  return ok({ items });
});

export const POST = conErrores(async (req) => {
  const sesion = await identity.requireSession(req, ["rtv", "ventanilla", "supervisor"]);
  const body = await req.json().catch(() => null);
  const input = CrearExcepcionSchema.parse(body);
  const creada = await crearExcepcion({
    tipo: input.tipo,
    tramiteId: input.tramiteId,
    motivo: input.motivo,
    solicitanteId: sesion.usuarioId,
  });
  return ok(creada, 201);
});
