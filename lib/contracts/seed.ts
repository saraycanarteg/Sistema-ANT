import type { Usuario, Vehiculo } from "./entidades";

// Datos ficticios comunes. Cada módulo los usa en su propio seed.ts.
// Las cédulas pasan el dígito verificador pero no pertenecen a nadie.
// Con DEMO_FECHA=2026-06-15, las placas terminadas en 5 están en su mes.

export const OTP_DEMO = "123456";
export const CLAVE_PERSONAL_DEMO = "demo1234";

export const CIUDADANOS: Usuario[] = [
  { id: "c1", cedula: "1700000019", nombre: "Ana Demo", roles: ["ciudadano"], usuario: null, sedeId: null, mfa: false },
  { id: "c2", cedula: "1700000027", nombre: "Bruno Prueba", roles: ["ciudadano"], usuario: null, sedeId: null, mfa: false },
  { id: "c3", cedula: "1700000035", nombre: "Carla Ficticia", roles: ["ciudadano"], usuario: null, sedeId: null, mfa: false },
  { id: "c4", cedula: "1700000043", nombre: "Diego Ejemplo", roles: ["ciudadano"], usuario: null, sedeId: null, mfa: false },
  { id: "c5", cedula: "0100000058", nombre: "Elena Simulada", roles: ["ciudadano"], usuario: null, sedeId: null, mfa: false },
  { id: "c6", cedula: "0900000068", nombre: "Fabián Muestra", roles: ["ciudadano"], usuario: null, sedeId: null, mfa: false },
  { id: "c7", cedula: "1700000076", nombre: "Gabriela Test", roles: ["ciudadano"], usuario: null, sedeId: null, mfa: false },
  { id: "c8", cedula: "1700000084", nombre: "Héctor Sintético", roles: ["ciudadano"], usuario: null, sedeId: null, mfa: false },
];

export const PERSONAL: Usuario[] = [
  { id: "p-rtv1", cedula: "1700001017", nombre: "Operador RTV 1", roles: ["rtv"], usuario: "rtv1", sedeId: "quito-norte", mfa: true },
  { id: "p-ventanilla1", cedula: "1700001025", nombre: "Operador Ventanilla 1", roles: ["ventanilla"], usuario: "ventanilla1", sedeId: "quito-norte", mfa: true },
  { id: "p-mixto", cedula: "1700001033", nombre: "Operador Mixto", roles: ["rtv", "ventanilla"], usuario: "operador.mixto", sedeId: "quito-norte", mfa: true },
  { id: "p-supervisor1", cedula: "1700001041", nombre: "Supervisora 1", roles: ["supervisor"], usuario: "supervisor1", sedeId: "quito-norte", mfa: true },
  { id: "p-supervisor2", cedula: "1700001058", nombre: "Supervisor 2", roles: ["supervisor"], usuario: "supervisor2", sedeId: "quito-norte", mfa: true },
  { id: "p-auditor1", cedula: "1700001066", nombre: "Auditora 1", roles: ["auditor"], usuario: "auditor1", sedeId: null, mfa: true },
];

export const RUC_EMPRESA_DEMO = "1790000000001";

type VehiculoDemo = Vehiculo & { caso: string; escenario: string };

export const VEHICULOS: VehiculoDemo[] = [
  { placa: "PDA-1005", vin: "9DEMOANT000000001", municipioId: "quito", propietarioId: "1700000019", representanteCedula: null, anio: 2019, exento: false, convenioMunicipioId: null, caso: "Todo al día, en su mes", escenario: "E1" },
  { placa: "PDB-2003", vin: "9DEMOANT000000002", municipioId: "quito", propietarioId: "1700000019", representanteCedula: null, anio: 2017, exento: false, convenioMunicipioId: null, caso: "Atrasada: multa por calendarización y multa ANT, se pagan en la orden", escenario: "E2" },
  { placa: "PDC-3007", vin: "9DEMOANT000000003", municipioId: "quito", propietarioId: "1700000019", representanteCedula: null, anio: 2016, exento: false, convenioMunicipioId: null, caso: "Bloqueo ANT: entidad, motivo y siguiente paso", escenario: "E2" },
  { placa: "PDD-4008", vin: "9DEMOANT000000004", municipioId: "quito", propietarioId: "1700000019", representanteCedula: null, anio: 2020, exento: false, convenioMunicipioId: null, caso: "SPPAT y tasa de Prefectura pendientes, adelantada", escenario: "E1" },
  { placa: "PDE-5005", vin: "9DEMOANT000000005", municipioId: "quito", propietarioId: "1700000019", representanteCedula: null, anio: 2018, exento: false, convenioMunicipioId: null, caso: "El SRI simulado no responde", escenario: "E3" },
  { placa: "PDF-6006", vin: "9DEMOANT000000006", municipioId: "quito", propietarioId: "1700000027", representanteCedula: null, anio: 2015, exento: false, convenioMunicipioId: null, caso: "RTV condicionada, aprobada en la re-revisión", escenario: "E7" },
  { placa: "PDG-7009", vin: "9DEMOANT000000007", municipioId: "quito", propietarioId: "1700000027", representanteCedula: null, anio: 2026, exento: true, convenioMunicipioId: null, caso: "Vehículo nuevo exento de RTV: turno de ventanilla", escenario: "E7" },
  { placa: "PDH-8005", vin: "9DEMOANT000000008", municipioId: "quito", propietarioId: "1700000035", representanteCedula: null, anio: 2019, exento: false, convenioMunicipioId: null, caso: "El propietario es otra persona (Ana recibe NO_TITULAR)", escenario: "E4" },
  { placa: "PDI-9006", vin: "9DEMOANT000000009", municipioId: "quito", propietarioId: RUC_EMPRESA_DEMO, representanteCedula: "1700000019", anio: 2021, exento: false, convenioMunicipioId: null, caso: "Empresa con representante autorizado (Ana)", escenario: "E4" },
  { placa: "ADA-1105", vin: "9DEMOANT000000010", municipioId: "cuenca", propietarioId: "1700000043", representanteCedula: null, anio: 2018, exento: false, convenioMunicipioId: "quito", caso: "Convenio inter-GAD: se atiende en la sede compartida de Quito", escenario: "E1" },
  { placa: "PDK-1205", vin: "9DEMOANT000000011", municipioId: "quito", propietarioId: "1700000027", representanteCedula: null, anio: 2012, exento: false, convenioMunicipioId: null, caso: "RTV rechazada", escenario: "E7" },
  { placa: "GDA-2205", vin: "9DEMOANT000000012", municipioId: "guayaquil", propietarioId: "0900000068", representanteCedula: null, anio: 2020, exento: false, convenioMunicipioId: null, caso: "Todo al día en Guayaquil, aislamiento entre municipios", escenario: "E1" },
];
