import { z } from "zod";
import { audit } from "@/lib/audit";
import {
  ErrorDominio,
  hoy,
  type Matricula,
  type Tramite,
  type Vehiculo,
} from "@/lib/contracts";
import {
  listarMatriculasPorPlaca,
  obtenerMatriculaPorId,
  obtenerMatriculaPorTramite,
  obtenerMatriculaVigentePorPlaca,
  solicitarCierre,
} from "@/lib/integracion";
import { rtv } from "@/lib/rtv";
import { tramites } from "@/lib/tramites";
import { turnos } from "@/lib/turnos";
import { registro } from "./index";

export const CierreSchema = z.object({
  tramiteId: z.string().min(1),
  token: z.string().trim().min(1).optional(),
});

export interface DocumentoMatricula {
  matricula: Matricula;
  vehiculo: Vehiculo | null;
  tramite: Tramite | null;
}

export async function cerrarMatricula(
  tramiteId: string,
  operadorId: string,
  token?: string,
): Promise<Matricula> {
  const tramite = await tramites.get(tramiteId);
  if (!tramite) throw new ErrorDominio("RECURSO_NO_ENCONTRADO", "Trámite no encontrado");

  if (tramite.estado === "rtv_aprobada") {
    const resultadoRtv = await rtv.resultadoDe(tramiteId);
    if (resultadoRtv && resultadoRtv.operadorId === operadorId) {
      throw new ErrorDominio(
        "SEGREGACION_FUNCIONES_VIOLADA",
        "Quien realizó la revisión técnica no puede cerrar este trámite",
      );
    }
  } else {
    const vehiculo = await registro.vehiculo(tramite.placa);
    if (tramite.estado !== "turno_reservado" || !vehiculo?.exento) {
      throw new ErrorDominio("TRANSICION_INVALIDA", "El trámite no está listo para ventanilla");
    }
    if (!token) {
      throw new ErrorDominio(
        "VALIDACION_INVALIDA",
        "Los vehículos exentos requieren validar el código QR del turno de ventanilla",
      );
    }
    const consumido = await turnos.consumirQR(token, tramite.placa, "ventanilla", operadorId);
    if (consumido.tramiteId !== tramiteId) {
      throw new ErrorDominio(
        "VALIDACION_INVALIDA",
        "El código QR consumido no corresponde a este trámite",
      );
    }
  }

  const vigente = await obtenerMatriculaVigentePorPlaca(tramite.placa);
  if (vigente && vigente.anio === hoy().getFullYear()) {
    throw new ErrorDominio(
      "TRANSICION_INVALIDA",
      "El vehículo ya cuenta con una matrícula vigente para este año",
    );
  }

  const enCierre = await tramites.setEstado(tramiteId, "cierre_solicitado", operadorId);

  try {
    const matricula = await solicitarCierre(enCierre, operadorId);
    await tramites.setEstado(tramiteId, "matriculado", operadorId);
    await audit.emit({ tramiteId, tipo: "registro.cierre_completado", actor: operadorId });
    return matricula;
  } catch (error) {
    await audit.emit({ tramiteId, tipo: "registro.cierre_pendiente", actor: operadorId });
    throw error;
  }
}

export async function historicoPorPlaca(placa: string): Promise<Matricula[]> {
  const vehiculo = await registro.vehiculo(placa);
  if (!vehiculo) throw new ErrorDominio("RECURSO_NO_ENCONTRADO", "Vehículo no encontrado");

  return listarMatriculasPorPlaca(placa);
}

export async function obtenerMatriculaVigente(placa: string): Promise<Matricula> {
  const matricula = await obtenerMatriculaVigentePorPlaca(placa);
  if (!matricula) {
    throw new ErrorDominio(
      "RECURSO_NO_ENCONTRADO",
      "No existe una matrícula vigente emitida para esta placa",
    );
  }
  return matricula;
}

export async function obtenerDocumentoMatricula(id: string): Promise<DocumentoMatricula> {
  const matricula = (await obtenerMatriculaPorId(id)) ?? (await obtenerMatriculaPorTramite(id));

  if (!matricula) {
    throw new ErrorDominio(
      "RECURSO_NO_ENCONTRADO",
      "El documento solo está disponible cuando la matrícula tiene acuse registral",
    );
  }

  const tramite = await tramites.get(matricula.tramiteId);
  if (tramite && tramite.estado === "cierre_solicitado") {
    throw new ErrorDominio(
      "RECURSO_NO_ENCONTRADO",
      "La matrícula aún no cuenta con acuse del registro nacional",
    );
  }

  const vehiculo = await registro.vehiculo(matricula.placa);
  return { matricula, vehiculo, tramite };
}
