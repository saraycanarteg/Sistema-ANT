import { ErrorDominio } from "@/lib/contracts";

export function verificarSolicitante(solicitante: string, cedula: string): void {
  if (solicitante !== cedula) {
    throw new ErrorDominio("ACCESO_DENEGADO", "No tienes acceso a este trámite");
  }
}
