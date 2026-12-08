import type { PuertoRtv } from "@/lib/contracts";
import { conectar } from "@/lib/servicios";
import { listarFilasDelDia, obtenerResultadoDeTramite } from "./service";

export const rtv: PuertoRtv = conectar("rtv", {
  resultadoDe: obtenerResultadoDeTramite,
  listarDelDia: listarFilasDelDia,
});
