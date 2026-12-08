import { z } from "zod";
import { conErrores, ok } from "@/lib/contracts/http";
import { alterarEvento } from "@/lib/audit/demo";
import { identity } from "@/lib/identity";

const Cuerpo = z.object({ seq: z.number().int().positive().optional() }).default({});

// SOLO DEMO: altera un evento con el trigger apagado para mostrar que la verificación lo detecta.
export const POST = conErrores(async (req) => {
  const sesion = await identity.requireSession(req, ["auditor", "supervisor"]);
  const { seq } = Cuerpo.parse(await req.json().catch(() => ({})));
  return ok(await alterarEvento(seq, sesion.usuarioId));
});
