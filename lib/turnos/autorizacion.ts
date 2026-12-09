import { ErrorDominio } from "@/lib/contracts";

export function verificarSolicitante(solicitante: string, cedula: string): void {
  if (!cedula) {
    throw new ErrorDominio("SERVICIO_NO_DISPONIBLE", "No se pudo confirmar tu identidad; intenta en unos minutos");
  }
  if (solicitante !== cedula) {
    throw new ErrorDominio("ACCESO_DENEGADO", "No tienes acceso a este trámite");
  }
}
