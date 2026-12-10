import { and, eq, inArray, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { ErrorDominio, hoy, type PuertoExcepciones } from "@/lib/contracts";
import { audit } from "@/lib/audit";
import { anulacionesConciliacion } from "@/lib/audit/schema";
import { excepciones } from "@/lib/excepciones";
import { conciliar, fuentesReales, type Diferencia, type Fuentes, type TipoDiferencia } from "./index";

// Dueño: Kenned. Ciclo correctivo (plan de seguridad P1.6): una diferencia crítica de la
// conciliación que invalida una matrícula abre un ticket de anulación en excepciones
// (dos supervisores distintos lo aprueban en 24 h; la anulación la ejecuta ventanilla).
// Aquí solo se abre el ticket: anular sin doble aprobación sería otra puerta trasera.

// Diferencias que dejan una matrícula sin sustento: la atención RTV por la puerta trasera
// y las matrículas emitidas sin RTV aprobada o sin pago. Las demás se investigan.
export const TIPOS_ANULABLES: readonly TipoDiferencia[] = [
  "atencion_sin_turno_valido",
  "matricula_sin_rtv_aprobada",
  "matricula_sin_pago",
];

export const claveDiferencia = (tipo: string, tramiteId: string) => `${tipo}:${tramiteId}`;

export interface Dependencias {
  fuentes: Fuentes;
  excepciones: Pick<PuertoExcepciones, "crear">;
}

const reales: Dependencias = { fuentes: fuentesReales, excepciones };

export interface AnulacionAbierta {
  excepcionId: string;
  yaExistia: boolean;
}

export async function abrirAnulacion(
  entrada: { fecha: string; tramiteId: string; tipo: TipoDiferencia },
  actorId: string,
  deps: Dependencias = reales,
): Promise<AnulacionAbierta> {
  if (!TIPOS_ANULABLES.includes(entrada.tipo)) {
    throw new ErrorDominio("VALIDACION_INVALIDA", "Esta diferencia se investiga; no abre una anulación");
  }

  // Se vuelve a conciliar en el servidor: no se confía en lo que diga el navegador.
  const c = await conciliar(entrada.fecha, deps.fuentes);
  const diferencia = c.diferencias.find(
    (d): d is Diferencia & { tramiteId: string } =>
      d.tipo === entrada.tipo && d.tramiteId === entrada.tramiteId && d.severidad === "critica",
  );
  if (!diferencia) {
    throw new ErrorDominio("RECURSO_NO_ENCONTRADO", "La conciliación de ese día no muestra esa diferencia");
  }

  // Se reserva el lugar antes de crear el ticket: la clave compuesta hace que dos clics
  // (o dos auditores) a la vez abran un solo ticket.
  const [reservada] = await db
    .insert(anulacionesConciliacion)
    .values({
      tramiteId: entrada.tramiteId,
      tipoDiferencia: entrada.tipo,
      fecha: entrada.fecha,
      abiertaPor: actorId,
      abiertaEn: hoy().toISOString(),
    })
    .onConflictDoNothing()
    .returning({ tramiteId: anulacionesConciliacion.tramiteId });

  const clave = and(
    eq(anulacionesConciliacion.tramiteId, entrada.tramiteId),
    eq(anulacionesConciliacion.tipoDiferencia, entrada.tipo),
  );

  if (!reservada) {
    const [existente] = await db
      .select({ excepcionId: anulacionesConciliacion.excepcionId })
      .from(anulacionesConciliacion)
      .where(clave);
    if (!existente?.excepcionId) {
      throw new ErrorDominio("TRANSICION_INVALIDA", "El ticket de anulación se está abriendo; intenta en un momento");
    }
    return { excepcionId: existente.excepcionId, yaExistia: true };
  }

  try {
    const excepcion = await deps.excepciones.crear({
      tipo: "anulacion_matricula",
      tramiteId: entrada.tramiteId,
      motivo: `Conciliación del ${entrada.fecha}: ${diferencia.detalle}`,
      solicitanteId: actorId,
    });
    await db
      .update(anulacionesConciliacion)
      .set({ excepcionId: excepcion.id })
      .where(and(clave, isNull(anulacionesConciliacion.excepcionId)));
    await audit.emit({
      tramiteId: entrada.tramiteId,
      tipo: "conciliacion.anulacion_solicitada",
      actor: actorId,
      datos: { excepcionId: excepcion.id, tipoDiferencia: entrada.tipo, fecha: entrada.fecha },
    });
    return { excepcionId: excepcion.id, yaExistia: false };
  } catch (e) {
    // Sin ticket no queda la reserva: se puede volver a intentar.
    await db.delete(anulacionesConciliacion).where(and(clave, isNull(anulacionesConciliacion.excepcionId)));
    throw e;
  }
}

// Para el panel: qué diferencias de la lista ya tienen ticket abierto.
export async function anulacionesDe(diferencias: Diferencia[]): Promise<Record<string, string>> {
  const ids = [...new Set(diferencias.filter((d) => d.tramiteId && TIPOS_ANULABLES.includes(d.tipo)).map((d) => d.tramiteId!))];
  if (ids.length === 0) return {};
  const filas = await db
    .select()
    .from(anulacionesConciliacion)
    .where(inArray(anulacionesConciliacion.tramiteId, ids));
  return Object.fromEntries(
    filas.filter((f) => f.excepcionId).map((f) => [claveDiferencia(f.tipoDiferencia, f.tramiteId), f.excepcionId!]),
  );
}
