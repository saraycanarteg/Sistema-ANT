import type { PuertoRtv } from "@/lib/contracts";
import { listarFilasDelDia, obtenerResultadoDeTramite } from "./service";

export const rtv: PuertoRtv = {
  resultadoDe: obtenerResultadoDeTramite,
  listarDelDia: listarFilasDelDia,
};
