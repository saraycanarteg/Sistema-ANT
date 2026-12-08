import { z } from "zod";
import { conErrores, ok } from "@/lib/contracts/http";
import { identity } from "@/lib/identity";
import { integracion, setLegadoCaido } from "@/lib/integracion";

const ConfiguracionLegado = z.object({ caido: z.boolean() });

export const POST = conErrores(async (req) => {
  await identity.requireSession(req, ["supervisor"]);
  const body = await req.json().catch(() => null);
  const input = ConfiguracionLegado.parse(body);
  await setLegadoCaido(input.caido);
  return ok(await integracion.estado());
});
