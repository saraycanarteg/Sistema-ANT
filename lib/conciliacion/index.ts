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
  // Tickets de anulación ya abiertos, por "tipo:tramiteId" (solo con datos reales).
  anulaciones?: Record<string, string>;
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
const sedeDe = (f: FilaDia) => f.sedeId ?? "(sin sede)";
type PorSede = Conciliacion["porSede"][number];

// 1) Atención RTV sin turno válido: la "puerta trasera".
function atencionesSinTurno(listaRtv: FilaDia[], listaTurnos: FilaDia[]): Diferencia[] {
  const turnosPorId = new Map(listaTurnos.filter((t) => t.turnoId).map((t) => [t.turnoId!, t]));
  return listaRtv.flatMap((a): Diferencia[] => {
    const turno = a.turnoId ? turnosPorId.get(a.turnoId) : undefined;
    if (turno && turnoValido(turno.estado)) return [];
    const detalle = turno
      ? `Atendido con el turno ${a.turnoId}, que está cancelado`
      : `Atendido con el turno ${a.turnoId ?? "(ninguno)"}, que no existe en el sistema de turnos`;
    return [{ tipo: "atencion_sin_turno_valido", severidad: "critica", detalle, tramiteId: a.tramiteId, turnoId: a.turnoId, sedeId: a.sedeId }];
  });
}

// 2) Más atendidos que turnos por sede (Caso Jaque: 144 turnos, 204 atendidos).
// Se cuentan turnos distintos: una re-revisión usa el mismo turno.
function contarPorSede(listaTurnos: FilaDia[], listaRtv: FilaDia[]): PorSede[] {
  const sedes = [...new Set([...listaTurnos, ...listaRtv].map(sedeDe))].sort((a, b) => a.localeCompare(b));
  return sedes.map((sedeId) => ({
    sedeId,
    turnos: listaTurnos.filter((t) => sedeDe(t) === sedeId && turnoValido(t.estado)).length,
    atendidos: new Set(listaRtv.filter((a) => sedeDe(a) === sedeId).map((a) => a.turnoId ?? a.tramiteId)).size,
  }));
}

function sedesConDeMas(porSede: PorSede[]): Diferencia[] {
  return porSede
    .filter((s) => s.atendidos > s.turnos)
    .map((s) => ({
      tipo: "mas_atendidos_que_turnos",
      severidad: "critica",
      detalle: `${s.atendidos} atendidos y solo ${s.turnos} turnos válidos (${s.atendidos - s.turnos} de más)`,
      sedeId: s.sedeId,
    }));
}

// 3) Turno sin pago: no hay turno sin pago, ni siquiera para exentos.
// Las consultas van en paralelo; el orden del resultado se conserva.
async function turnosSinPago(listaTurnos: FilaDia[], pagado: (id: string) => Promise<boolean>): Promise<Diferencia[]> {
  const validos = listaTurnos.filter((t) => turnoValido(t.estado));
  const pagados = await Promise.all(validos.map((t) => pagado(t.tramiteId)));
  return validos
    .filter((_, i) => !pagados[i])
    .map((t) => ({ tipo: "turno_sin_pago", severidad: "critica", detalle: "Turno emitido sin pago verificado", tramiteId: t.tramiteId, turnoId: t.turnoId, sedeId: t.sedeId }));
}

// 4) y 5) Matrícula sin RTV aprobada (salvo exentos) y matrícula sin pago.
async function matriculasIrregulares(listaMatriculas: FilaDia[], fuentes: Fuentes, pagado: (id: string) => Promise<boolean>): Promise<Diferencia[]> {
  const revisiones = await Promise.all(
    listaMatriculas.map(async (m) => {
      const [aprobada, estaPagada] = await Promise.all([fuentes.rtvAprobada(m.tramiteId), pagado(m.tramiteId)]);
      const exenta = aprobada ? false : await fuentes.esExento(m.tramiteId);
      return { m, sinRtv: !aprobada && !exenta, sinPago: !estaPagada };
    }),
  );
  return revisiones.flatMap(({ m, sinRtv, sinPago }) => {
    const d: Diferencia[] = [];
    if (sinRtv) d.push({ tipo: "matricula_sin_rtv_aprobada", severidad: "critica", detalle: "Matrícula emitida sin RTV aprobada y sin exención", tramiteId: m.tramiteId });
    if (sinPago) d.push({ tipo: "matricula_sin_pago", severidad: "critica", detalle: "Matrícula emitida sin pago verificado", tramiteId: m.tramiteId });
    return d;
  });
}

// 6) Pagado sin turno: aviso, puede reservar otro día.
function pagadosSinTurno(listaPagos: FilaDia[], listaTurnos: FilaDia[]): Diferencia[] {
  const conTurno = new Set(listaTurnos.filter((t) => turnoValido(t.estado)).map((t) => t.tramiteId));
  return listaPagos
    .filter((p) => !conTurno.has(p.tramiteId))
    .map((p) => ({ tipo: "pagado_sin_turno", severidad: "aviso", detalle: "Pagó hoy y aún no tiene turno válido", tramiteId: p.tramiteId }));
}

export async function conciliar(fecha: string, fuentes: Fuentes = fuentesReales): Promise<Conciliacion> {
  const [listaTurnos, listaRtv, listaPagos, listaMatriculas] = await Promise.all([
    fuentes.turnosDelDia(fecha),
    fuentes.rtvDelDia(fecha),
    fuentes.pagosDelDia(fecha),
    fuentes.matriculasDelDia(fecha),
  ]);

  // Un pago de hoy ya confirma; si no, se pregunta al puerto (pudo pagarse otro día).
  const pagadosHoy = new Set(listaPagos.map((p) => p.tramiteId));
  const pagado = async (id: string) => pagadosHoy.has(id) || fuentes.estaPagado(id);

  const porSede = contarPorSede(listaTurnos, listaRtv);
  const [sinPago, matriculas] = await Promise.all([
    turnosSinPago(listaTurnos, pagado),
    matriculasIrregulares(listaMatriculas, fuentes, pagado),
  ]);
  const diferencias = [
    ...atencionesSinTurno(listaRtv, listaTurnos),
    ...sedesConDeMas(porSede),
    ...sinPago,
    ...matriculas,
    ...pagadosSinTurno(listaPagos, listaTurnos),
  ];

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
