import { hoyISO } from "@/lib/contracts";
import { conErrores, ok } from "@/lib/contracts/http";
import { identity } from "@/lib/identity";
import { recaudacionDia } from "@/lib/pagos";
import { Fecha } from "@/lib/pagos/validacion";
export const GET = conErrores(async (req: Request) => {
  await identity.requireSession(req, ["supervisor", "auditor"]);
  const fecha = Fecha.parse(new URL(req.url).searchParams.get("fecha") ?? hoyISO());
  return ok(await recaudacionDia(fecha));
});
