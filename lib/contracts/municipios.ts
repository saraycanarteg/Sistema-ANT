import type { MunicipioId, Servicio } from "./entidades";
import type { Fuente } from "./prevalidacion";

// Tomado de ant-sistema/especificacion/perfiles/gad-*-sim.json (perfiles sintéticos).

export interface Municipio {
  id: MunicipioId;
  nombre: string;
  entidadTransito: string;
  multaRezagoUsd: number;
  prorrogas: { digito: number; vigenteHasta: string; normaRef: string }[];
  exencionRtvNuevosAnios: number; // 0 = sin exención
  maxReprogramaciones: number;
  slaDerechosDias: number;
  convenios: MunicipioId[]; // municipios que pueden atenderse en sus sedes compartidas
  modoIntegracion: "legado" | "directo";
  tasas: { codigo: string; descripcion: string; fuente: Fuente }[];
}

export interface Sede {
  id: string;
  nombre: string;
  municipioId: MunicipioId;
  servicios: Servicio[];
  compartidaCon: MunicipioId[];
  diasHabiles: number[]; // 1 = lunes … 6 = sábado
  horaInicio: string;
  horaFin: string;
  duracionFranjaMin: number;
  capacidadPorFranja: number;
}

export const MUNICIPIOS: Record<MunicipioId, Municipio> = {
  quito: {
    id: "quito",
    nombre: "Distrito Metropolitano de Quito",
    entidadTransito: "AMT Quito",
    multaRezagoUsd: 25,
    prorrogas: [],
    exencionRtvNuevosAnios: 2,
    maxReprogramaciones: 2,
    slaDerechosDias: 10,
    convenios: ["cuenca"],
    modoIntegracion: "legado",
    tasas: [
      { codigo: "SRI_IPVM_SPPAT", descripcion: "Matrícula / IPVM SRI (incluye tasa SPPAT)", fuente: "SRI" },
      { codigo: "PREF_VIALIDAD", descripcion: "Tasa de vialidad provincial", fuente: "PREFECTURA" },
      { codigo: "GAD_RTV", descripcion: "Tasa municipal de RTV", fuente: "CRTV" },
    ],
  },
  guayaquil: {
    id: "guayaquil",
    nombre: "Municipio de Guayaquil",
    entidadTransito: "ATM Guayaquil",
    multaRezagoUsd: 50,
    prorrogas: [{ digito: 0, vigenteHasta: "2026-12-11", normaRef: "sim-atm-01" }],
    exencionRtvNuevosAnios: 0,
    maxReprogramaciones: 1,
    slaDerechosDias: 10,
    convenios: [],
    modoIntegracion: "directo",
    tasas: [
      { codigo: "SRI_IPVM_SPPAT", descripcion: "Matrícula / IPVM SRI (incluye tasa SPPAT)", fuente: "SRI" },
      { codigo: "GAD_MAT_GYE", descripcion: "Tasa cantonal de matriculación y RTV", fuente: "MUNICIPIO" },
    ],
  },
  cuenca: {
    id: "cuenca",
    nombre: "Municipio de Cuenca",
    entidadTransito: "EMOV Cuenca",
    multaRezagoUsd: 25,
    prorrogas: [],
    exencionRtvNuevosAnios: 1,
    maxReprogramaciones: 2,
    slaDerechosDias: 10,
    convenios: ["quito"],
    modoIntegracion: "legado",
    tasas: [
      { codigo: "SRI_IPVM_SPPAT", descripcion: "Matrícula / IPVM SRI (incluye tasa SPPAT)", fuente: "SRI" },
      { codigo: "GAD_MAT_CUE", descripcion: "Tasa cantonal de matriculación y RTV", fuente: "MUNICIPIO" },
    ],
  },
};

export const SEDES: Sede[] = [
  {
    id: "quito-norte",
    nombre: "Centro RTV Quito Norte",
    municipioId: "quito",
    servicios: ["rtv", "ventanilla"],
    compartidaCon: [],
    diasHabiles: [1, 2, 3, 4, 5, 6],
    horaInicio: "08:00",
    horaFin: "17:00",
    duracionFranjaMin: 15,
    capacidadPorFranja: 12,
  },
  {
    id: "sierra-compartida",
    nombre: "Centro Inter-GAD Sierra (Quito, convenio con Cuenca)",
    municipioId: "quito",
    servicios: ["rtv", "ventanilla"],
    compartidaCon: ["cuenca"],
    diasHabiles: [1, 2, 3, 4, 5],
    horaInicio: "08:00",
    horaFin: "16:30",
    duracionFranjaMin: 15,
    capacidadPorFranja: 16,
  },
  {
    id: "gye-norte",
    nombre: "Centro Mixto Guayaquil Norte",
    municipioId: "guayaquil",
    servicios: ["rtv", "ventanilla"],
    compartidaCon: [],
    diasHabiles: [1, 2, 3, 4, 5, 6],
    horaInicio: "07:30",
    horaFin: "17:00",
    duracionFranjaMin: 20,
    capacidadPorFranja: 18,
  },
];

// Calendario nacional: febrero = placa 1 … octubre = placa 9, noviembre = placa 0.
export const mesAsignadoDe = (placa: string) => {
  const digito = Number(placa.at(-1));
  return digito === 0 ? 11 : digito + 1;
};
