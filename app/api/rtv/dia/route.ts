import { hoyISO } from "@/lib/contracts";
import { conErrores, ok } from "@/lib/contracts/http";
import { identity } from "@/lib/identity";
import { FechaQuerySchema, listarAtencionesDelDia } from "@/lib/rtv/service";

export const GET = conErrores(async (req) => {
  await identity.requireSession(req, ["rtv", "supervisor", "auditor"]);
  const { searchParams } = new URL(req.url);
  const fechaParam = searchParams.get("fecha");
  const fecha = fechaParam ? FechaQuerySchema.parse(fechaParam) : hoyISO();
  const items = await listarAtencionesDelDia(fecha);
  return ok({ fecha, items });
});
