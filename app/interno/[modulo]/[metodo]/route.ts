import { z } from "zod";
import { apiError } from "@/lib/contracts";
import { conErrores, ok } from "@/lib/contracts/http";
import { esLocal, servicioActual } from "@/lib/servicios";
import { esModulo } from "@/lib/servicios/mapa";
import { PUERTOS } from "@/lib/servicios/puertos";
import { deserializar, tokenValido } from "@/lib/servicios/rpc";

const Cuerpo = z.object({ args: z.array(z.unknown()) });

// Llamada a un puerto desde otro servicio. Fuera de /api: el gateway no la publica y el
// proxy no pide cookie; la protege el token compartido SERVICIO_TOKEN. Solo existe con
// servicios separados y solo para los módulos que aloja este proceso.
export const POST = conErrores(async (req, ctx: RouteContext<"/interno/[modulo]/[metodo]">) => {
  const { modulo, metodo } = await ctx.params;
  if (!servicioActual() || !tokenValido(req) || !esModulo(modulo) || !esLocal(modulo)) {
    return apiError("RECURSO_NO_ENCONTRADO", "Ruta interna no disponible");
  }
  const puerto = PUERTOS[modulo] as Record<string, unknown>;
  const fn = Object.hasOwn(puerto, metodo) ? puerto[metodo] : undefined;
  if (typeof fn !== "function") {
    return apiError("RECURSO_NO_ENCONTRADO", `El puerto ${modulo} no tiene ${metodo}`);
  }
  const { args } = Cuerpo.parse(await req.json().catch(() => null));
  const valor: unknown = await fn(...args.map(deserializar));
  return ok({ valor: valor ?? null });
});
