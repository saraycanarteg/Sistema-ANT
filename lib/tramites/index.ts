import { ErrorDominio, puedeTransicionar, type PuertoTramites, type Tramite } from "@/lib/contracts";
import { conectar } from "@/lib/servicios";

// STUB de Fase 0 (dueño: Pablo): guarda en memoria, pero ya valida TRANSICIONES.
const memoria = new Map<string, Tramite>();

export const tramites: PuertoTramites = conectar("tramites", {
  async crear(i) {
    const ahora = new Date().toISOString();
    const tramite: Tramite = {
      id: `tramite-${memoria.size + 1}`,
      placa: i.placa,
      tipo: i.tipo,
      cedulaSolicitante: i.cedulaSolicitante,
      municipioId: "quito",
      estado: "iniciado",
      creadoEn: ahora,
      actualizadoEn: ahora,
    };
    memoria.set(tramite.id, tramite);
    return tramite;
  },
  async get(id) {
    return memoria.get(id) ?? null;
  },
  async setEstado(id, estado) {
    const actual = memoria.get(id);
    if (!actual) throw new ErrorDominio("RECURSO_NO_ENCONTRADO", "Trámite no encontrado");
    if (!puedeTransicionar(actual.estado, estado)) {
      throw new ErrorDominio("TRANSICION_INVALIDA", `No se puede pasar de ${actual.estado} a ${estado}`);
    }
    const nuevo = { ...actual, estado, actualizadoEn: new Date().toISOString() };
    memoria.set(id, nuevo);
    return nuevo;
  },
});
