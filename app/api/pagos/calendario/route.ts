import { conErrores, ok } from "@/lib/contracts/http";
import { pagos } from "@/lib/pagos";
import { ConsultaCalendario } from "@/lib/pagos/validacion";
export const GET = conErrores(async (req: Request) => {
  const { placa } = ConsultaCalendario.parse(Object.fromEntries(new URL(req.url).searchParams));
  return ok(await pagos.calendario(placa));
});
