import { z } from "zod";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { ErrorDominio } from "@/lib/contracts";
import { solicitarCierre } from "@/lib/integracion";
import { tramites } from "@/lib/tramites";
import { registro } from "./index";
import { matriculas } from "@/lib/integracion/schema";
import { eq } from "drizzle-orm";

export const CierreSchema = z.object({ tramiteId: z.string().min(1) });

export async function cerrarMatricula(tramiteId: string, operadorId: string) {
  const tramite = await tramites.get(tramiteId);
  if (!tramite) throw new ErrorDominio("RECURSO_NO_ENCONTRADO", "Trámite no encontrado");

  if (tramite.estado !== "rtv_aprobada") {
    const vehiculo = await registro.vehiculo(tramite.placa);
    if (tramite.estado !== "turno_reservado" || !vehiculo?.exento) {
      throw new ErrorDominio("TRANSICION_INVALIDA", "El trámite no está listo para ventanilla");
    }
  }

  await tramites.setEstado(tramiteId, "cierre_solicitado", operadorId);

  try {
    const matricula = await solicitarCierre(tramite, operadorId);
    await tramites.setEstado(tramiteId, "matriculado", operadorId);
    await audit.emit({ tramiteId, tipo: "registro.cierre_completado", actor: operadorId });
    return matricula;
  } catch (error) {
    await audit.emit({ tramiteId, tipo: "registro.cierre_pendiente", actor: operadorId });
    throw error;
  }
}

export async function historicoPorPlaca(placa: string) {
  const vehiculo = await registro.vehiculo(placa);
  if (!vehiculo) throw new ErrorDominio("RECURSO_NO_ENCONTRADO", "Vehículo no encontrado");

  return db.select().from(matriculas).where(eq(matriculas.placa, placa)).orderBy(matriculas.emitidaEn);
}
