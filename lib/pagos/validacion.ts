import { z } from "zod";
import { FUENTES } from "@/lib/externos";
import { ErrorDominio, Placa } from "@/lib/contracts";
export const Id = z.string().trim().min(1).max(128);
export const CrearOrden = z.object({ tramiteId: Id });
export const ConsultaPrevalidacion = z.object({ tramiteId: Id });
export const ConsultaCalendario = z.object({ placa: Placa });
export const ConfigurarFuente = z.object({ fuente: z.enum(FUENTES), caida: z.boolean(), latenciaMs: z.number().int().min(0).max(30000).optional() });
export const Pago = z.object({ optIn: z.object({ sms: z.boolean().optional(), whatsapp: z.boolean().optional() }).optional() });
export const Fecha = z.iso.date();
export async function cuerpo(req: Request, opcional = false): Promise<unknown> {
  const raw = await req.text();
  if (opcional && !raw.trim()) return {};
  try { return JSON.parse(raw); } catch { throw new ErrorDominio("VALIDACION_INVALIDA", "El cuerpo debe ser JSON válido"); }
}
