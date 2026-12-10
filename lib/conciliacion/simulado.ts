import type { FilaDia } from "@/lib/contracts";
import type { Fuentes } from "./index";

// Datos fijos para desarrollar y probar antes del Merge 2, cuando los listarDelDia de los
// demás todavía devuelven []. Un día pequeño con una diferencia de cada tipo, incluida la
// atención con turno inexistente que siembra Carlos ("turno-inexistente-9999").

const f = (tramiteId: string, estado: string, extra: Partial<FilaDia> = {}): FilaDia => ({
  tramiteId,
  estado,
  en: "2026-06-15T15:00:00.000Z",
  ...extra,
});

const TURNOS: FilaDia[] = [
  f("sim-t1", "consumido", { turnoId: "turno-1", sedeId: "quito-norte" }),
  f("sim-t2", "consumido", { turnoId: "turno-2", sedeId: "quito-norte" }),
  f("sim-t3", "cancelado", { turnoId: "turno-3", sedeId: "quito-norte" }),
  f("sim-t4", "vigente", { turnoId: "turno-4", sedeId: "gye-norte" }), // turno sin pago
  f("sim-t7", "consumido", { turnoId: "turno-7", sedeId: "quito-norte" }), // exento, ventanilla
];

const RTV: FilaDia[] = [
  f("sim-t1", "rtv_aprobada", { turnoId: "turno-1", sedeId: "quito-norte" }),
  f("sim-t2", "rtv_condicionada", { turnoId: "turno-2", sedeId: "quito-norte" }),
  f("sim-t2", "rtv_aprobada", { turnoId: "turno-2", sedeId: "quito-norte" }), // re-revisión: mismo turno
  f("sim-t3", "rtv_aprobada", { turnoId: "turno-3", sedeId: "quito-norte" }), // turno cancelado
  f("tramite-sin-turno-demo", "rtv_aprobada", { turnoId: "turno-inexistente-9999", sedeId: "quito-norte" }),
];

const PAGOS: FilaDia[] = [f("sim-t1", "pagada"), f("sim-t2", "pagada"), f("sim-t5", "pagada")]; // t5: pagó sin turno

const MATRICULAS: FilaDia[] = [
  f("sim-t1", "vigente"), // correcta
  f("sim-t6", "vigente"), // sin RTV y sin pago
  f("sim-t7", "vigente"), // exento: no necesita RTV
];

const PAGADOS = new Set(["sim-t1", "sim-t2", "sim-t3", "sim-t5", "sim-t7"]);
const RTV_APROBADA = new Set(["sim-t1", "sim-t2"]);
const EXENTOS = new Set(["sim-t7"]);

export const fuentesSimuladas: Fuentes = {
  origen: "simulado",
  turnosDelDia: async () => TURNOS,
  rtvDelDia: async () => RTV,
  pagosDelDia: async () => PAGOS,
  matriculasDelDia: async () => MATRICULAS,
  estaPagado: async (id) => PAGADOS.has(id),
  rtvAprobada: async (id) => RTV_APROBADA.has(id),
  esExento: async (id) => EXENTOS.has(id),
};
