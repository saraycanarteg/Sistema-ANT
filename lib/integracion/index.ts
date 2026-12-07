import type { PuertoIntegracion } from "@/lib/contracts";

// STUB de Fase 0 (dueño: Pablo). Aquí vive también RegistroPort con sus adaptadores
// LegadoSuit y RegistroDirecto (internos del módulo, elegidos con MODO_INTEGRACION).
export const integracion: PuertoIntegracion = {
  async estado() {
    return { legado: "arriba", modo: "legado", pendientes: 0 };
  },
};
