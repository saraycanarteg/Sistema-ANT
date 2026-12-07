import { hoyISO } from "@/lib/contracts";
import { conErrores, ok } from "@/lib/contracts/http";
import { integracion } from "@/lib/integracion";

// Prueba de humo: responde aunque los módulos sigan en stub.
export const GET = conErrores(async () => {
  return ok({ ok: true, hoy: hoyISO(), integracion: await integracion.estado() });
});
