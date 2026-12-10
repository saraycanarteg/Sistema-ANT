import { FUENTES, obligacionesDemo } from "@/lib/externos/fixtures";
import type { Fuente } from "@/lib/contracts";
import { ErrorApi } from "@/lib/api/cliente";
import {
  CrearTramite,
  fechaISO,
  hoy,
  ListaEspera,
  MUNICIPIOS,
  mesAsignadoDe,
  puedeTransicionar,
  Reprogramar,
  ReservarTurno,
  SEDES,
  SolicitarOtp,
  SolicitudDerechos,
  VerificarOtp,
  type Calendario,
  type CodigoError,
  type EstadoIntegracion,
  type EstadoTramite,
  type FilaTablero,
  type ItemPrevalidacion,
  type OrdenConItems,
  type Prevalidacion,
  type Recibo,
  type SedeDisponible,
  type Servicio,
  type Sesion,
  type Slot,
  type TramiteDetalle,
  type TurnoConQR,
} from "@/lib/contracts";
import { CIUDADANOS, CLAVE_PERSONAL_DEMO, OTP_DEMO, PERSONAL, VEHICULOS } from "@/lib/contracts/seed";

// Dueña: Saray. Backend falso en el navegador con las mismas formas que la API real.
// Se activa con NEXT_PUBLIC_USE_MOCKS (todo o por módulo). El estado vive en localStorage.
type ConfigFuente = {
  fuente: Fuente;
  caida: boolean;
  latenciaMs: number;
};

interface Estado {
  sesion: Sesion | null;
  pendienteOtp: string | null;
  tramites: TramiteDetalle[];
  ordenes: OrdenConItems[];
  recibos: Recibo[];
  turnos: TurnoConQR[];
  intentosSri: Record<string, number>;
  legadoCaido: boolean;
  espera: number;
  fuentes: ConfigFuente[];
prevalidaciones: Record<string, Prevalidacion>;
}

const CLAVE = "ant-mocks-v1";
const vacio = (): Estado => ({
  sesion: null,
  pendienteOtp: null,
  tramites: [],
  ordenes: [],
  recibos: [],
  turnos: [],
  intentosSri: {},
  legadoCaido: false,
  espera: 0,
  fuentes: FUENTES.map((fuente) => ({
  fuente,
  caida: false,
  latenciaMs: 100,
})),
prevalidaciones: {},
});

function cargar(): Estado {
  try {
    const crudo = localStorage.getItem(CLAVE);
    if (crudo) return { ...vacio(), ...(JSON.parse(crudo) as Estado) };
  } catch {}
  return vacio();
}

function guardar(e: Estado) {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(e));
  } catch {}
}

/** Con el ingreso real (lib/api/cliente.ts), copia la sesión para los módulos aún simulados. */
export function fijarSesionMock(sesion: Sesion | null) {
  const e = cargar();
  e.sesion = sesion;
  e.pendienteOtp = null;
  guardar(e);
}

export function reiniciarMocks() {
  try {
    localStorage.removeItem(CLAVE);
  } catch {}
}

function falla(codigo: CodigoError, mensaje: string): never {
  throw new ErrorApi(codigo, mensaje);
}
const ahora = () => hoy().toISOString();
const id = (prefijo: string) => `${prefijo}-${Math.random().toString(36).slice(2, 8)}`;
const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Número estable a partir de un texto, para que los cupos ocupados no cambien al recargar.
function hash(texto: string) {
  let h = 0;
  for (const c of texto) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
}

function exigirSesion(e: Estado) {
  return e.sesion ?? falla("NO_AUTENTICADO", "Tu sesión terminó. Vuelve a ingresar.");
}

function tramiteDe(e: Estado, tramiteId: string) {
  const s = exigirSesion(e);
  const t = e.tramites.find((x) => x.id === tramiteId) ?? falla("RECURSO_NO_ENCONTRADO", "Trámite no encontrado");
  if (t.cedulaSolicitante !== s.cedula) falla("ACCESO_DENEGADO", "Este trámite no es tuyo");
  return t;
}

function mover(t: TramiteDetalle, a: EstadoTramite, motivo?: string) {
  if (t.estado === a) return;
  if (!puedeTransicionar(t.estado, a)) falla("TRANSICION_INVALIDA", `No se puede pasar de ${t.estado} a ${a}`);
  t.estado = a;
  t.actualizadoEn = ahora();
  t.historial.push({ estado: a, en: t.actualizadoEn, actor: "sistema", motivo });
}

const vehiculo = (placa: string) => VEHICULOS.find((v) => v.placa === placa);

function calendario(placa: string): Calendario {
  const v = vehiculo(placa);
  const municipio = MUNICIPIOS[v?.municipioId ?? "quito"];
  const mesAsignado = mesAsignadoDe(placa);
  const mes = hoy().getMonth() + 1;
  const situacion = mes === mesAsignado ? "en_mes" : mes < mesAsignado ? "adelantado" : "atrasado";
  const prorroga = municipio.prorrogas.find((p) => p.digito === Number(placa.at(-1)));
  return {
    placa,
    mesAsignado,
    situacion,
    multaRezagoUsd: situacion === "atrasado" && !prorroga ? municipio.multaRezagoUsd : 0,
    prorrogaHasta: prorroga?.vigenteHasta,
  };
}

function itemsDe(
  e: Estado,
  placa: string
): ItemPrevalidacion[] {
  const v =
    vehiculo(placa) ??
    falla(
      "RECURSO_NO_ENCONTRADO",
      "Vehículo no encontrado"
    );

  const obligaciones = obligacionesDemo(v);
  const items: ItemPrevalidacion[] = [];

  for (const fuente of FUENTES) {
    const config = e.fuentes.find(
      (f) => f.fuente === fuente
    );

    const datos = obligaciones.filter(
      (i) => i.fuente === fuente
    );

    if (config?.caida || (config?.latenciaMs ?? 0) >= 2000) {
      const base = datos[0];

      if (base) {
        items.push({
          ...base,
          estado: "sin_respuesta",
          valorUsd: 0,
          detalle: `${fuente} no respondió a tiempo`,
          siguientePaso:
            "Volvemos a consultar cada 10 segundos.",
        });
      }

      continue;
    }

    items.push(...datos);
  }

  const cal = calendario(placa);

  if (cal.multaRezagoUsd > 0) {
    items.push({
      concepto: "multa",
      fuente: "MUNICIPIO",
      estado: "pendiente",
      valorUsd: cal.multaRezagoUsd,
      detalle: "Multa por calendarización (demo)",
      entidad: MUNICIPIOS[v.municipioId].entidadTransito,
    });
  }

  return items;
}
function prevalidar(
  e: Estado,
  tramiteId: string
): Prevalidacion {
  const t = tramiteDe(e, tramiteId);
  const anterior = e.prevalidaciones[tramiteId];

  if (
    anterior &&
    t.estado !== "iniciado" &&
    t.estado !== "prevalidacion_pendiente"
  ) {
    return anterior;
  }

  let items = itemsDe(e, t.placa);

  if (
    anterior &&
    t.estado === "prevalidacion_pendiente"
  ) {
    const pendientes = new Set(
      anterior.items
        .filter((i) => i.estado === "sin_respuesta")
        .map((i) => i.fuente)
    );

    items = [
      ...anterior.items.filter(
        (i) => !pendientes.has(i.fuente)
      ),
      ...items.filter(
        (i) => pendientes.has(i.fuente)
      ),
    ];
  }

  const hayBloqueo = items.some(
    (i) =>
      i.concepto === "bloqueo" &&
      i.estado === "pendiente"
  );

  const haySinRespuesta = items.some(
    (i) => i.estado === "sin_respuesta"
  );

  if (
    t.estado === "iniciado" ||
    t.estado === "prevalidacion_pendiente"
  ) {
    mover(
      t,
      hayBloqueo
        ? "bloqueado"
        : haySinRespuesta
          ? "prevalidacion_pendiente"
          : "prevalidado"
    );
  }

  const total = items
    .filter((i) => i.estado === "pendiente")
    .reduce((s, i) => s + i.valorUsd, 0);

  const resultado: Prevalidacion = {
    tramiteId,
    items,
    totalUsd: Math.round(total * 100) / 100,
    hayBloqueo,
    haySinRespuesta,
    requiereRtv: !vehiculo(t.placa)?.exento,
    consultadoEn: ahora(),
  };

  e.prevalidaciones[tramiteId] = resultado;

  return resultado;
}

function slots(e: Estado, sedeId: string, fecha: string, servicio: Servicio): Slot[] {
  const sede = SEDES.find((s) => s.id === sedeId) ?? falla("RECURSO_NO_ENCONTRADO", "Sede no encontrada");
  const dia = new Date(`${fecha}T12:00:00`).getDay();
  if (!sede.diasHabiles.includes(dia === 0 ? 7 : dia)) return [];
  const [hi, mi] = sede.horaInicio.split(":").map(Number);
  const [hf, mf] = sede.horaFin.split(":").map(Number);
  const lista: Slot[] = [];
  for (let m = hi * 60 + mi; m + sede.duracionFranjaMin <= hf * 60 + mf; m += sede.duracionFranjaMin) {
    const hora = `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
    const slotId = `${sedeId}|${fecha}|${hora}|${servicio}`;
    const azar = hash(slotId) % 10;
    const base = azar < 2 ? sede.capacidadPorFranja : Math.floor((azar / 10) * sede.capacidadPorFranja);
    const propios = e.turnos.filter(
      (t) => t.estado === "vigente" && `${t.sedeId}|${t.fecha}|${t.hora}|${t.servicio}` === slotId,
    ).length;
    lista.push({
      id: slotId,
      sedeId,
      servicio,
      fecha,
      hora,
      capacidad: sede.capacidadPorFranja,
      ocupados: Math.min(sede.capacidadPorFranja, base + propios),
    });
  }
  return lista;
}

function tomarSlot(e: Estado, slotId: string) {
  const [sedeId, fecha, hora, servicio] = slotId.split("|");
  const slot =
    slots(e, sedeId, fecha, servicio as Servicio).find((s) => s.hora === hora) ??
    falla("RECURSO_NO_ENCONTRADO", "Ese horario no existe");
  if (slot.ocupados >= slot.capacidad) falla("CUPO_AGOTADO", "Ese horario se acaba de llenar");
  return slot;
}

// El QR real lo firma Alexander con QR_SECRET; solo lleva id y vencimiento.
const qr = (turnoId: string, fecha: string) => `ANT-QR.${turnoId}.${fecha}`;

function estadoIntegracion(e: Estado): EstadoIntegracion {
  return { legado: e.legadoCaido ? "caido" : "arriba", modo: "legado", pendientes: e.legadoCaido ? 3 : 0 };
}

type Manejador = (e: Estado, m: RegExpMatchArray, cuerpo: unknown, url: URL) => unknown;

const RUTAS: [string, RegExp, Manejador][] = [
  ["POST", /^\/api\/auth\/otp$/, (e, _m, cuerpo) => {
    const c = SolicitarOtp.parse(cuerpo);
    if ("usuario" in c) {
      const p = PERSONAL.find((x) => x.usuario === c.usuario);
      if (!p || c.clave !== CLAVE_PERSONAL_DEMO) falla("NO_AUTENTICADO", "Usuario o contraseña incorrectos");
    }
    e.pendienteOtp = "cedula" in c ? c.cedula : c.usuario;
    return { destino: "09•••••321", expiraEn: new Date(Date.now() + 5 * 60_000).toISOString() };
  }],
  
  ["POST", /^\/api\/auth\/verify$/, (e, _m, cuerpo) => {
    const c = VerificarOtp.parse(cuerpo);
    if (e.pendienteOtp !== c.identificador) falla("OTP_INVALIDO", "Primero solicita el código");
    if (c.codigo !== OTP_DEMO) falla("OTP_INVALIDO", "Código incorrecto");
    const u = PERSONAL.find((x) => x.usuario === c.identificador) ??
      CIUDADANOS.find((x) => x.cedula === c.identificador) ?? {
        id: id("c"),
        cedula: c.identificador,
        nombre: "Ciudadano de prueba",
        roles: ["ciudadano" as const],
        mfa: false,
      };
    e.pendienteOtp = null;
    e.sesion = {
      usuarioId: u.id,
      cedula: u.cedula,
      nombre: u.nombre,
      roles: u.roles,
      mfa: u.mfa,
      expiraEn: new Date(Date.now() + 30 * 60_000).toISOString(),
    };
    return e.sesion;
  }],
  ["GET", /^\/api\/pagos\/dia$/, (e, _m, _c, url) => {
  const s = exigirSesion(e);

  if (
    !s.roles.includes("supervisor") &&
    !s.roles.includes("auditor")
  ) {
    falla("ACCESO_DENEGADO", "No tienes permisos");
  }

  const fecha =
    url.searchParams.get("fecha") ?? fechaISO(hoy());

  const recibos = e.recibos.filter(
    (r) => fechaISO(new Date(r.pagadoEn)) === fecha
  );

  return {
    fecha,
    totalUsd:
      Math.round(
        recibos.reduce((s, r) => s + r.totalUsd, 0) * 100
      ) / 100,
    cantidad: recibos.length,
    recibos,
    fuentes: e.fuentes,
  };
}],
["POST", /^\/api\/pagos\/fuentes$/, (e, _m, cuerpo) => {
  const s = exigirSesion(e);

  if (!s.roles.includes("supervisor")) {
    falla("ACCESO_DENEGADO", "Solo el supervisor puede configurar fuentes");
  }

  const config = cuerpo as Partial<ConfigFuente>;

  const fuente = e.fuentes.find(
    (f) => f.fuente === config.fuente
  );

  if (!fuente) {
    falla("VALIDACION_INVALIDA", "Fuente inválida");
  }

  if (typeof config.caida !== "boolean") {
    falla("VALIDACION_INVALIDA", "Estado inválido");
  }

  if (
    config.latenciaMs !== undefined &&
    (
      !Number.isInteger(config.latenciaMs) ||
      config.latenciaMs < 0 ||
      config.latenciaMs > 30000
    )
  ) {
    falla("VALIDACION_INVALIDA", "Latencia inválida");
  }

  fuente.caida = config.caida;

  if (config.latenciaMs !== undefined) {
    fuente.latenciaMs = config.latenciaMs;
  }

  return fuente;
}],
  ["GET", /^\/api\/auth\/me$/, (e) => exigirSesion(e)],
  ["POST", /^\/api\/auth\/logout$/, (e) => {
    e.sesion = null;
    return { ok: true };
  }],

  ["POST", /^\/api\/tramites$/, (e, _m, cuerpo) => {
    const s = exigirSesion(e);
    const c = CrearTramite.parse(cuerpo);
    const v =
      VEHICULOS.find((x) => x.placa === c.placa || x.vin === c.vin) ??
      falla("RECURSO_NO_ENCONTRADO", "No encontramos ese vehículo en el registro");
    if (v.propietarioId !== s.cedula && v.representanteCedula !== s.cedula) {
      falla("NO_TITULAR", "No figuras como propietario ni representante de este vehículo");
    }
    const abierto = e.tramites.find(
      (t) => t.placa === v.placa && !["matriculado", "anulado", "rtv_rechazada"].includes(t.estado),
    );
    if (abierto) return abierto;
    const en = ahora();
    const t: TramiteDetalle = {
      id: id("tr"),
      placa: v.placa,
      tipo: c.tipo,
      cedulaSolicitante: s.cedula,
      municipioId: v.municipioId,
      estado: "iniciado",
      creadoEn: en,
      actualizadoEn: en,
      historial: [{ estado: "iniciado", en, actor: s.nombre }],
      turnoId: null,
      ordenId: null,
      matriculaId: null,
    };
    e.tramites.unshift(t);
    return t;
  }],
  ["GET", /^\/api\/tramites\/mis$/, (e) => {
    const s = exigirSesion(e);
    return e.tramites.filter((t) => t.cedulaSolicitante === s.cedula);
  }],
  ["GET", /^\/api\/tramites\/([^/]+)$/, (e, m) => tramiteDe(e, m[1])],

  ["GET", /^\/api\/pagos\/prevalidar$/, (e, _m, _c, url) => prevalidar(e, url.searchParams.get("tramiteId") ?? "")],
  ["GET", /^\/api\/pagos\/calendario$/, (_e, _m, _c, url) =>
    calendario((url.searchParams.get("placa") ?? "").toUpperCase())],
  ["POST", /^\/api\/pagos\/ordenes$/, (e, _m, cuerpo) => {
    const { tramiteId } = cuerpo as { tramiteId: string };
    const t = tramiteDe(e, tramiteId);
    const existente = e.ordenes.find((o) => o.id === t.ordenId);
    if (existente) return existente;
    const p = prevalidar(e, tramiteId);
    if (p.hayBloqueo) falla("BLOQUEO_VIGENTE", "El vehículo tiene un bloqueo vigente");
    if (p.haySinRespuesta) falla("PREVALIDACION_PENDIENTE", "Aún falta la respuesta de una entidad");
    const items = p.items.filter((i) => i.estado === "pendiente");
    const orden: OrdenConItems = {
      id: id("op"),
      tramiteId,
      totalUsd: p.totalUsd,
      hash: hash(JSON.stringify(items)).toString(16).padStart(8, "0").repeat(8),
      estado: "pendiente",
      creadaEn: ahora(),
      items,
    };
    e.ordenes.push(orden);
    t.ordenId = orden.id;
    return orden;
  }],
  ["POST", /^\/api\/pagos\/ordenes\/([^/]+)\/pagar$/, (e, m) => {
    const orden = e.ordenes.find((o) => o.id === m[1]) ?? falla("RECURSO_NO_ENCONTRADO", "Orden no encontrada");
    const previo = e.recibos.find((r) => r.ordenId === orden.id);
    if (previo) return previo; // pagar dos veces devuelve el mismo recibo
    const t = tramiteDe(e, orden.tramiteId);
    orden.estado = "pagada";
    const recibo: Recibo = { id: id("rc"), ordenId: orden.id, tramiteId: t.id, totalUsd: orden.totalUsd, pagadoEn: ahora() };
    e.recibos.push(recibo);
    mover(t, "pagado");
    return recibo;
  }],

  ["GET", /^\/api\/turnos\/sedes$/, (e, _m, _c, url) => {
    const t = tramiteDe(e, url.searchParams.get("tramiteId") ?? "");
    return SEDES.filter((s) => s.municipioId === t.municipioId || s.compartidaCon.includes(t.municipioId)).map(
      (s): SedeDisponible => ({ ...s, porConvenio: s.municipioId !== t.municipioId }),
    );
  }],
  ["GET", /^\/api\/turnos\/slots$/, (e, _m, _c, url) =>
    slots(
      e,
      url.searchParams.get("sedeId") ?? "",
      url.searchParams.get("fecha") ?? "",
      (url.searchParams.get("servicio") ?? "rtv") as Servicio,
    )],
  ["GET", /^\/api\/turnos\/tablero$/, (e) => {
    const fecha = fechaISO(hoy());
    const filas: FilaTablero[] = SEDES.flatMap((s) =>
      s.servicios.map((servicio) => {
        const lista = slots(e, s.id, fecha, servicio);
        return {
          sedeId: s.id,
          sede: s.nombre,
          servicio,
          capacidadHoy: lista.reduce((n, x) => n + x.capacidad, 0),
          libresHoy: lista.reduce((n, x) => n + x.capacidad - x.ocupados, 0),
          esperaMin: 5 + (hash(s.id + servicio) % 25),
          proximoLibre: lista.find((x) => x.ocupados < x.capacidad)?.hora ?? null,
        };
      }),
    );
    return { filas, integracion: estadoIntegracion(e), actualizadoEn: ahora() };
  }],
  ["POST", /^\/api\/turnos$/, (e, _m, cuerpo) => {
    const c = ReservarTurno.parse(cuerpo);
    const t = tramiteDe(e, c.tramiteId);
    if (e.turnos.some((x) => x.tramiteId === t.id && x.estado === "vigente")) {
      falla("TURNO_DUPLICADO", "Este trámite ya tiene un turno vigente");
    }
    if (t.estado !== "pagado") falla("PAGO_NO_VERIFICADO", "Primero paga la orden de este trámite");
    const slot = tomarSlot(e, c.slotId);
    const turnoId = id("tu");
    const turno: TurnoConQR = {
      id: turnoId,
      tramiteId: t.id,
      sedeId: slot.sedeId,
      servicio: slot.servicio,
      fecha: slot.fecha,
      hora: slot.hora,
      estado: "vigente",
      reprogramaciones: 0,
      qr: qr(turnoId, slot.fecha),
    };
    e.turnos.push(turno);
    t.turnoId = turnoId;
    mover(t, "turno_reservado");
    return turno;
  }],
  ["GET", /^\/api\/turnos\/([^/]+)$/, (e, m) => {
    const turno = e.turnos.find((x) => x.id === m[1]) ?? falla("RECURSO_NO_ENCONTRADO", "Turno no encontrado");
    tramiteDe(e, turno.tramiteId);
    return turno;
  }],
  ["POST", /^\/api\/turnos\/([^/]+)\/reprogramar$/, (e, m, cuerpo) => {
    const { slotId } = Reprogramar.parse(cuerpo);
    const turno =
      e.turnos.find((x) => x.id === m[1] && x.estado === "vigente") ??
      falla("RECURSO_NO_ENCONTRADO", "Turno no encontrado");
    const t = tramiteDe(e, turno.tramiteId);
    if (turno.reprogramaciones >= MUNICIPIOS[t.municipioId].maxReprogramaciones) {
      falla("REPROGRAMACIONES_AGOTADAS", "Ya usaste todas las reprogramaciones gratuitas");
    }
    const slot = tomarSlot(e, slotId);
    Object.assign(turno, {
      sedeId: slot.sedeId,
      fecha: slot.fecha,
      hora: slot.hora,
      reprogramaciones: turno.reprogramaciones + 1,
      qr: qr(turno.id, slot.fecha),
    });
    return turno;
  }],
  ["POST", /^\/api\/turnos\/([^/]+)\/cancelar$/, (e, m) => {
    const turno =
      e.turnos.find((x) => x.id === m[1] && x.estado === "vigente") ??
      falla("RECURSO_NO_ENCONTRADO", "Turno no encontrado");
    const t = tramiteDe(e, turno.tramiteId);
    turno.estado = "cancelado";
    t.turnoId = null;
    mover(t, "pagado", "Turno cancelado por el ciudadano");
    return turno;
  }],
  ["POST", /^\/api\/turnos\/([^/]+)\/lista-espera$/, (e, m, cuerpo) => {
    ListaEspera.parse(cuerpo);
    tramiteDe(e, m[1]);
    e.espera += 1;
    return { posicion: e.espera };
  }],

  ["GET", /^\/api\/integracion\/estado$/, (e) => estadoIntegracion(e)],
  ["POST", /^\/api\/integracion\/legado$/, (e, _m, cuerpo) => {
    e.legadoCaido = Boolean((cuerpo as { caido?: boolean }).caido);
    return estadoIntegracion(e);
  }],

  ["POST", /^\/api\/privacidad\/solicitudes$/, (_e, _m, cuerpo) => {
    SolicitudDerechos.parse(cuerpo);
    return { id: id("lopdp"), venceEn: new Date(hoy().getTime() + 10 * 86_400_000).toISOString() };
  }],
];

export async function mockApi(metodo: "GET" | "POST", ruta: string, cuerpo?: unknown) {
  await esperar(250 + Math.random() * 350);
  const url = new URL(ruta, "https://mock.local");
  for (const [m, patron, manejar] of RUTAS) {
    const coincide = m === metodo ? url.pathname.match(patron) : null;
    if (!coincide) continue;
    const e = cargar();
    try {
      const respuesta = manejar(e, coincide, cuerpo, url);
      guardar(e);
      return structuredClone(respuesta);
    } catch (err) {
      guardar(e);
      if (err instanceof ErrorApi) throw err;
      if (err && typeof err === "object" && "issues" in err) {
        const issues = (err as { issues: { message: string }[] }).issues;
        throw new ErrorApi("VALIDACION_INVALIDA", issues.map((i) => i.message).join("; "));
      }
      throw err;
    }
  }
  throw new ErrorApi("RECURSO_NO_ENCONTRADO", `Mock sin ruta para ${metodo} ${url.pathname}`);
}
