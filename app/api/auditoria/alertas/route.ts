import { z } from "zod";
import { conErrores, ok } from "@/lib/contracts/http";
import { listarAlertas } from "@/lib/antifraude/alertas";
import { identity } from "@/lib/identity";

const Consulta = z.object({ revisada: z.enum(["true", "false"]).optional() });

// Alertas de antifraude, las más recientes primero. ?revisada=false: solo las pendientes.
export const GET = conErrores(async (req) => {
  await identity.requireSession(req, ["auditor", "supervisor"]);
  const { revisada } = Consulta.parse({ revisada: new URL(req.url).searchParams.get("revisada") ?? undefined });
  return ok(await listarAlertas(revisada === undefined ? undefined : revisada === "true"));
});
