import type { FilaDia } from "@/lib/contracts";
import { hoy } from "@/lib/contracts";
import { pagos } from "@/lib/pagos";
import { registro } from "@/lib/registro";
import { rtv } from "@/lib/rtv";
import { tramites } from "@/lib/tramites";
import { turnos } from "@/lib/turnos";

// Dueño: Kenned. Conciliación diaria: cruza turnos, RTV, pagos y registro de un día para
// detectar el patrón del Caso Jaque (más atendidos que turnos emitidos).
// Solo usa los puertos de los demás módulos; nunca lee sus tablas.

export type TipoDiferencia =
  | "atencion_sin_turno_valido"
  | "mas_atendidos_que_turnos"
  | "turno_sin_pago"
  | "matricula_sin_rtv_aprobada"
  | "matricula_sin_pago"
  | "pagado_sin_turno";

export interface Diferencia {
  tipo: TipoDiferencia;
  severidad: "critica" | "aviso"; // aviso: puede ser legítimo (pagó hoy, reserva mañana)
  detalle: string;
  tramiteId?: string;
  turnoId?: string;
  sedeId?: string;
}

export interface Conciliacion {
  fecha: string;
  generadoEn: string;
  origen: "puertos" | "simulado";
  cuadra: boolean; // true si no hay diferencias críticas
  totales: { turnos: number; atenciones: number; pagos: number; matriculas: number };
  porSede: { sedeId: string; turnos: number; atendidos: number }[];
  diferencias: Diferencia[];
}

// Lo que la conciliación necesita de otros módulos. Las listas del día dan los
// candidatos; las consultas puntuales los confirman (un turno de hoy pudo pagarse ayer).
export interface Fuentes {
  origen: Conciliacion["origen"];
  turnosDelDia(fecha: string): Promise<FilaDia[]>;
  rtvDelDia(fecha: string): Promise<FilaDia[]>;
  pagosDelDia(fecha: string): Promise<FilaDia[]>;
  matriculasDelDia(fecha: string): Promise<FilaDia[]>;
  estaPagado(tramiteId: string): Promise<boolean>;
  rtvAprobada(tramiteId: string): Promise<boolean>;
  esExento(tramiteId: string): Promise<boolean>;
}

export const fuentesReales: Fuentes = {
  origen: "puertos",
  turnosDelDia: (f) => turnos.listarDelDia(f),
  rtvDelDia: (f) => rtv.listarDelDia(f),
  pagosDelDia: (f) => pagos.listarDelDia(f),
  matriculasDelDia: (f) => registro.listarDelDia(f),
  estaPagado: (id) => pagos.estaPagado(id),
  rtvAprobada: async (id) => (await rtv.resultadoDe(id))?.resultado === "aprobada",
  esExento: async (id) => {
    const t = await tramites.get(id);
    return t ? ((await registro.vehiculo(t.placa))?.exento ?? false) : false;
  },
};

// Un turno vale si existe y no se canceló (vigente o consumido en el check-in).
const turnoValido = (estado: string) => estado !== "cancelado";

export async function conciliar(fecha: string, fuentes: Fuentes = fuentesReales): Promise<Conciliacion> {
  const [listaTurnos, listaRtv, listaPagos, listaMatriculas] = await Promise.all([
    fuentes.turnosDelDia(fecha),
    fuentes.rtvDelDia(fecha),
    fuentes.pagosDelDia(fecha),
    fuentes.matriculasDelDia(fecha),
  ]);

  const diferencias: Diferencia[] = [];
  const turnosPorId = new Map(listaTurnos.filter((t) => t.turnoId).map((t) => [t.turnoId!, t]));
  const tramitesConTurno = new Set(listaTurnos.filter((t) => turnoValido(t.estado)).map((t) => t.tramiteId));
  const tramitesPagadosHoy = new Set(listaPagos.map((p) => p.tramiteId));

  // 1) Atención RTV sin turno válido: la "puerta trasera".
  for (const a of listaRtv) {
    const turno = a.turnoId ? turnosPorId.get(a.turnoId) : undefined;
    if (!turno || !turnoValido(turno.estado)) {
      diferencias.push({
        tipo: "atencion_sin_turno_valido",
        severidad: "critica",
        detalle: turno ? `Atendido con el turno ${a.turnoId}, que está cancelado` : `Atendido con el turno ${a.turnoId ?? "(ninguno)"}, que no existe en el sistema de turnos`,
        tramiteId: a.tramiteId,
        turnoId: a.turnoId,
        sedeId: a.sedeId,
      });
    }
  }

  // 2) Más atendidos que turnos por sede (Caso Jaque: 144 turnos, 204 atendidos).
  // Se cuentan turnos distintos: una re-revisión usa el mismo turno.
  const sedes = new Set([...listaTurnos, ...listaRtv].map((f) => f.sedeId ?? "(sin sede)"));
  const porSede = [...sedes].sort().map((sedeId) => ({
    sedeId,
    turnos: listaTurnos.filter((t) => (t.sedeId ?? "(sin sede)") === sedeId && turnoValido(t.estado)).length,
    atendidos: new Set(listaRtv.filter((a) => (a.sedeId ?? "(sin sede)") === sedeId).map((a) => a.turnoId ?? a.tramiteId)).size,
  }));
  for (const s of porSede) {
    if (s.atendidos > s.turnos) {
      diferencias.push({
        tipo: "mas_atendidos_que_turnos",
        severidad: "critica",
        detalle: `${s.atendidos} atendidos y solo ${s.turnos} turnos válidos (${s.atendidos - s.turnos} de más)`,
        sedeId: s.sedeId,
      });
    }
  }

  // 3) Turno sin pago: no hay turno sin pago, ni siquiera para exentos.
  for (const t of listaTurnos.filter((x) => turnoValido(x.estado))) {
    if (!tramitesPagadosHoy.has(t.tramiteId) && !(await fuentes.estaPagado(t.tramiteId))) {
      diferencias.push({ tipo: "turno_sin_pago", severidad: "critica", detalle: "Turno emitido sin pago verificado", tramiteId: t.tramiteId, turnoId: t.turnoId, sedeId: t.sedeId });
    }
  }

  // 4) y 5) Matrícula sin RTV aprobada (salvo exentos) y matrícula sin pago.
  for (const m of listaMatriculas) {
    if (!(await fuentes.rtvAprobada(m.tramiteId)) && !(await fuentes.esExento(m.tramiteId))) {
      diferencias.push({ tipo: "matricula_sin_rtv_aprobada", severidad: "critica", detalle: "Matrícula emitida sin RTV aprobada y sin exención", tramiteId: m.tramiteId });
    }
    if (!tramitesPagadosHoy.has(m.tramiteId) && !(await fuentes.estaPagado(m.tramiteId))) {
      diferencias.push({ tipo: "matricula_sin_pago", severidad: "critica", detalle: "Matrícula emitida sin pago verificado", tramiteId: m.tramiteId });
    }
  }

  // 6) Pagado sin turno: aviso, puede reservar otro día.
  for (const p of listaPagos) {
    if (!tramitesConTurno.has(p.tramiteId)) {
      diferencias.push({ tipo: "pagado_sin_turno", severidad: "aviso", detalle: "Pagó hoy y aún no tiene turno válido", tramiteId: p.tramiteId });
    }
  }

  return {
    fecha,
    generadoEn: hoy().toISOString(),
    origen: fuentes.origen,
    cuadra: !diferencias.some((d) => d.severidad === "critica"),
    totales: { turnos: listaTurnos.length, atenciones: listaRtv.length, pagos: listaPagos.length, matriculas: listaMatriculas.length },
    porSede,
    diferencias,
  };
}
