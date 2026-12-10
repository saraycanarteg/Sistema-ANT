import { z } from "zod";
import { conErrores, ok } from "@/lib/contracts/http";
import { intentarAlterar } from "@/lib/audit/demo";
import { identity } from "@/lib/identity";

const Cuerpo = z.object({ seq: z.number().int().positive().optional() }).default({});

// SOLO DEMO: la app intenta apagar el trigger y alterar un evento; con el rol mínimo la base
// lo rechaza y el intento queda en la bitácora (ver lib/audit/demo.ts).
export const POST = conErrores(async (req) => {
  const sesion = await identity.requireSession(req, ["auditor", "supervisor"]);
  const { seq } = Cuerpo.parse(await req.json().catch(() => ({})));
  return ok(await intentarAlterar(seq, sesion.usuarioId));
});
