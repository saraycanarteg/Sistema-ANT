import { hoyISO } from "@/lib/contracts";
import { conErrores, ok } from "@/lib/contracts/http";
import { identity } from "@/lib/identity";
import { FechaSchema, listarTurnosDelDia } from "@/lib/turnos/service";

export const GET = conErrores(async (req) => {
  await identity.requireSession(req, ["rtv", "ventanilla", "supervisor", "auditor"]);
  const param = new URL(req.url).searchParams.get("fecha");
  const fecha = param ? FechaSchema.parse(param) : hoyISO();
  return ok({ fecha, items: await listarTurnosDelDia(fecha) });
});
