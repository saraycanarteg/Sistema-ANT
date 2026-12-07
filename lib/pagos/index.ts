import { mesAsignadoDe, type PuertoPagos } from "@/lib/contracts";

// STUB de Fase 0 (dueño: Alexander T.): prevalidación "todo al día" para cualquier trámite.
export const pagos: PuertoPagos = {
  async prevalidar(tramiteId) {
    return {
      tramiteId,
      items: [
        { concepto: "impuesto", fuente: "SRI", estado: "pendiente", valorUsd: 120, detalle: "Matrícula / IPVM 2026", entidad: "SRI" },
        { concepto: "sppat", fuente: "SRI", estado: "pendiente", valorUsd: 19, detalle: "Tasa SPPAT", entidad: "SRI" },
        { concepto: "tasa_rtv", fuente: "CRTV", estado: "pendiente", valorUsd: 28, detalle: "Tasa municipal de RTV", entidad: "AMT Quito" },
        { concepto: "multa", fuente: "ANT", estado: "ok", valorUsd: 0, detalle: "Sin multas", entidad: "ANT" },
        { concepto: "bloqueo", fuente: "ANT", estado: "ok", valorUsd: 0, detalle: "Sin bloqueos", entidad: "ANT" },
      ],
      totalUsd: 167,
      hayBloqueo: false,
      haySinRespuesta: false,
      requiereRtv: true,
      consultadoEn: new Date().toISOString(),
    };
  },
  async estaPagado() {
    return true;
  },
  async calendario(placa) {
    return { placa, mesAsignado: mesAsignadoDe(placa), situacion: "en_mes", multaRezagoUsd: 0 };
  },
  async listarDelDia() {
    return [];
  },
};
