import { z } from "zod";
import { conErrores, ok } from "@/lib/contracts/http";
import { listarEventos } from "@/lib/audit/bitacora";
import { identity } from "@/lib/identity";

// Sin esquema de esta consulta en lib/contracts: se valida aquí con Zod.
const Consulta = z.object({
  tramiteId: z.string().trim().min(1, "tramiteId vacío").max(64, "tramiteId demasiado largo").optional(),
});

// Con ?tramiteId=: la línea de tiempo de ese trámite en orden. Sin él: los 200 últimos.
export const GET = conErrores(async (req) => {
  await identity.requireSession(req, ["auditor", "supervisor"]);
  const { searchParams } = new URL(req.url);
  const { tramiteId } = Consulta.parse({ tramiteId: searchParams.get("tramiteId") ?? undefined });
  return ok(await listarEventos(tramiteId));
});
