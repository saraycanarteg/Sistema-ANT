"use client";

import { useState } from "react";
import {
  AlertTriangle,
  Car,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Gauge,
  QrCode,
  RefreshCw,
  RotateCcw,
  XCircle,
} from "lucide-react";
import { Aviso } from "@/components/app/Aviso";
import { Boton } from "@/components/app/Boton";
import { Campo, Selector } from "@/components/app/Campo";
import { EstadoInsignia, Insignia } from "@/components/app/Insignia";
import { useNotificar } from "@/components/app/Notificaciones";
import {
  AvisoError,
  Cargando,
  Dato,
  EncabezadoPagina,
  formatoDia,
  formatoFecha,
  Tarjeta,
  Vacio,
} from "@/components/app/Pagina";
import { ROL_ETIQUETA, useSesion } from "@/components/app/SesionProvider";
import { StatCards, TONO_ICONO, type Stat } from "@/components/app/StatCards";
import { aErrorApi, type ErrorApi, pedir } from "@/lib/api/cliente";
import { useCarga } from "@/lib/api/useCarga";
import { type EstadoTramite, type ResultadoRTV, SEDES } from "@/lib/contracts";
import type { AtencionRtvDto } from "@/lib/rtv/types";

interface DiaResponse {
  fecha: string;
  items: AtencionRtvDto[];
}

const NOMBRE_SEDE = new Map(SEDES.map((s) => [s.id, s.nombre]));

const ESTADOS_RTV = new Set<EstadoTramite>([
  "rtv_en_curso",
  "rtv_aprobada",
  "rtv_condicionada",
  "rtv_rechazada",
]);

function esEstadoTramite(valor: string): valor is EstadoTramite {
  return ESTADOS_RTV.has(valor as EstadoTramite);
}

export default function StaffRtvPage() {
  const { sesion, tieneRol } = useSesion();
  const notificar = useNotificar();
  const { datos, error, cargando, recargar } = useCarga(
    () => pedir<DiaResponse>("GET", "/api/rtv/dia"),
    "rtv-dia",
  );

  const [errorAccion, setErrorAccion] = useState<ErrorApi | null>(null);
  const [ultimoResultado, setUltimoResultado] = useState<ResultadoRTV | null>(null);
  const [token, setToken] = useState("");
  const [placa, setPlaca] = useState("");
  const [sedeId, setSedeId] = useState(SEDES[0]?.id ?? "quito-norte");
  const [enviandoCheckin, setEnviandoCheckin] = useState(false);
  const [accionTurnoId, setAccionTurnoId] = useState<string | null>(null);

  const puedeOperar = tieneRol("rtv");
  const items = datos?.items ?? [];
  const totalEnCurso = items.filter((i) => i.estado === "rtv_en_curso").length;
  const totalAprobadas = items.filter((i) => i.estado === "rtv_aprobada").length;
  const totalObservadas = items.filter(
    (i) => i.estado === "rtv_condicionada" || i.estado === "rtv_rechazada",
  ).length;

  const stats: Stat[] = [
    {
      key: "total",
      label: "Atenciones hoy",
      value: items.length,
      hint: datos?.fecha ? formatoDia(datos.fecha) : "Jornada actual",
      icon: Car,
      tone: TONO_ICONO.celeste,
    },
    {
      key: "curso",
      label: "En línea RTV",
      value: totalEnCurso,
      hint: "Esperando lectura de equipos",
      icon: Clock,
      tone: TONO_ICONO.amarillo,
    },
    {
      key: "aprobadas",
      label: "Aprobadas",
      value: totalAprobadas,
      hint: "Listas para cierre en ventanilla",
      icon: CheckCircle2,
      tone: TONO_ICONO.verde,
    },
    {
      key: "observadas",
      label: "Condicionadas / rechazadas",
      value: totalObservadas,
      hint: "1 re-revisión gratis si es condicionada",
      icon: AlertTriangle,
      tone: TONO_ICONO.rojo,
    },
  ];

  async function handleCheckin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorAccion(null);
    setEnviandoCheckin(true);
    try {
      const creada = await pedir<AtencionRtvDto>("POST", "/api/rtv/checkin", {
        token: token.trim(),
        placa: placa.trim().toUpperCase(),
        sedeId,
      });
      setToken("");
      setPlaca("");
      notificar(`Check-in registrado para el turno ${creada.turnoId}.`);
      await recargar();
    } catch (err) {
      setErrorAccion(aErrorApi(err));
    } finally {
      setEnviandoCheckin(false);
    }
  }

  async function handleRecibirResultado(turnoId: string) {
    setErrorAccion(null);
    setAccionTurnoId(turnoId);
    try {
      const res = await pedir<ResultadoRTV>(
        "POST",
        `/api/rtv/${encodeURIComponent(turnoId)}/resultado`,
      );
      setUltimoResultado(res);
      notificar(
        `Resultado del equipo recibido: ${res.resultado}.`,
        res.resultado === "rechazada" ? "error" : "exito",
      );
      await recargar();
    } catch (err) {
      setErrorAccion(aErrorApi(err));
    } finally {
      setAccionTurnoId(null);
    }
  }

  async function handleReRevision(turnoId: string) {
    setErrorAccion(null);
    setAccionTurnoId(turnoId);
    try {
      await pedir<AtencionRtvDto>("POST", `/api/rtv/${encodeURIComponent(turnoId)}/re-revision`);
      notificar(`Re-revisión sin nuevo pago iniciada para el turno ${turnoId}.`);
      await recargar();
    } catch (err) {
      setErrorAccion(aErrorApi(err));
    } finally {
      setAccionTurnoId(null);
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <EncabezadoPagina
        migas={[{ etiqueta: "Personal ANT", href: "/staff" }, { etiqueta: "Centro RTV" }]}
        titulo="Centro de Revisión Técnica"
        descripcion="Check-in por QR de un solo uso, lectura directa desde los equipos de línea y re-revisión sin nuevo pago."
        estado={
          sesion ? (
            <Insignia tono={puedeOperar ? "info" : "neutro"}>
              {sesion.roles.map((r) => ROL_ETIQUETA[r]).join(" · ")}
            </Insignia>
          ) : undefined
        }
        accion={
          <Boton variante="contorno" onClick={() => void recargar()} cargando={cargando}>
            <RefreshCw />
            Actualizar
          </Boton>
        }
      />

      <StatCards stats={stats} />

      {error && <AvisoError error={error} reintentar={() => void recargar()} />}
      {errorAccion && <AvisoError error={errorAccion} />}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <div className="space-y-6">
          {ultimoResultado && (
            <Tarjeta
              titulo="Último informe de equipos"
              icono={
                ultimoResultado.resultado === "aprobada" ? (
                  <CheckCircle2 className="text-verde" />
                ) : ultimoResultado.resultado === "condicionada" ? (
                  <AlertTriangle className="text-cafe" />
                ) : (
                  <XCircle className="text-rojo" />
                )
              }
              accion={
                <Insignia
                  tono={
                    ultimoResultado.resultado === "aprobada"
                      ? "exito"
                      : ultimoResultado.resultado === "condicionada"
                        ? "aviso"
                        : "error"
                  }
                >
                  {ultimoResultado.resultado}
                  {ultimoResultado.reRevision ? " · Re-revisión" : ""}
                </Insignia>
              }
              className="animate-in duration-300 fade-in slide-in-from-bottom-2"
            >
              <dl className="divide-y divide-borde text-sm">
                <Dato etiqueta="Trámite" valor={ultimoResultado.tramiteId} mono />
                <Dato etiqueta="Turno" valor={ultimoResultado.turnoId} mono />
                <Dato etiqueta="Operador" valor={ultimoResultado.operadorId} mono />
                <Dato etiqueta="Lectura" valor={formatoFecha(ultimoResultado.en, true)} />
              </dl>
              {ultimoResultado.defectos.length > 0 && (
                <div className="mt-4 rounded-md bg-superficie p-3.5 text-sm">
                  <p className="rotulo mb-2">Defectos detectados por la línea RTV</p>
                  <ul className="list-disc space-y-1 pl-5 text-texto-suave">
                    {ultimoResultado.defectos.map((defecto) => (
                      <li key={defecto}>{defecto}</li>
                    ))}
                  </ul>
                </div>
              )}
            </Tarjeta>
          )}

          <Tarjeta
            titulo="Atenciones RTV del día"
            icono={<ClipboardCheck className="text-celeste" />}
            accion={
              datos?.fecha ? (
                <span className="font-mono text-xs text-texto-suave">{datos.fecha}</span>
              ) : undefined
            }
          >
            {cargando ? (
              <Cargando texto="Cargando atenciones RTV del día…" />
            ) : items.length === 0 ? (
              <Vacio titulo="Sin atenciones registradas hoy" icono={<Car />}>
                Registra un check-in con el QR del turno para iniciar la inspección técnica.
              </Vacio>
            ) : (
              <div className="-mx-5 overflow-x-auto md:-mx-6">
                <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="table-head">
                      <th className="py-2.5 pr-3 pl-5 md:pl-6">Turno / Trámite</th>
                      <th className="px-3 py-2.5">Placa</th>
                      <th className="px-3 py-2.5">Sede</th>
                      <th className="px-3 py-2.5">Estado</th>
                      <th className="px-3 py-2.5">Defectos</th>
                      <th className="py-2.5 pr-5 pl-3 text-right md:pr-6">Acción</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-borde">
                    {items.map((item) => {
                      const ocupado = accionTurnoId === item.turnoId;
                      return (
                        <tr key={item.turnoId} className="transition-colors hover:bg-superficie/70">
                          <td className="py-3 pr-3 pl-5 md:pl-6">
                            <div className="font-mono text-xs font-medium text-texto">
                              {item.turnoId}
                            </div>
                            <div className="font-mono text-xs text-texto-suave">
                              {item.tramiteId}
                            </div>
                          </td>
                          <td className="px-3 py-3 font-mono text-[13px] font-semibold text-texto">
                            {item.placa}
                          </td>
                          <td className="px-3 py-3 text-texto-suave">
                            {NOMBRE_SEDE.get(item.sedeId) ?? item.sedeId}
                          </td>
                          <td className="px-3 py-3">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {esEstadoTramite(item.estado) ? (
                                <EstadoInsignia estado={item.estado} />
                              ) : (
                                <Insignia tono="neutro">{item.estado}</Insignia>
                              )}
                              {item.reRevision && <Insignia tono="info">Re-revisión</Insignia>}
                            </div>
                          </td>
                          <td className="max-w-xs px-3 py-3 text-xs text-texto-suave">
                            {item.defectos.length > 0 ? item.defectos.join(" · ") : "Sin observaciones"}
                          </td>
                          <td className="py-3 pr-5 pl-3 text-right md:pr-6">
                            <div className="flex justify-end gap-2">
                              {puedeOperar && item.estado === "rtv_en_curso" && (
                                <Boton
                                  variante="primario"
                                  onClick={() => void handleRecibirResultado(item.turnoId)}
                                  cargando={ocupado}
                                  className="min-h-8 px-3 py-1.5 text-xs"
                                >
                                  <Gauge />
                                  Recibir resultado
                                </Boton>
                              )}
                              {puedeOperar &&
                                item.estado === "rtv_condicionada" &&
                                item.reRevisionesUsadas < 1 && (
                                  <Boton
                                    variante="secundario"
                                    onClick={() => void handleReRevision(item.turnoId)}
                                    cargando={ocupado}
                                    className="min-h-8 px-3 py-1.5 text-xs"
                                  >
                                    <RotateCcw />
                                    Re-revisión gratis
                                  </Boton>
                                )}
                              {(!puedeOperar ||
                                (item.estado !== "rtv_en_curso" &&
                                  !(
                                    item.estado === "rtv_condicionada" &&
                                    item.reRevisionesUsadas < 1
                                  ))) && <span className="text-xs text-texto-suave">—</span>}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Tarjeta>
        </div>

        <aside className="space-y-4">
          <Tarjeta titulo="Check-in de turno" icono={<QrCode className="text-celeste" />}>
            {puedeOperar ? (
              <form onSubmit={handleCheckin} className="space-y-4">
                <Campo
                  etiqueta="Token QR del turno"
                  ayuda="Se valida firma HMAC y se consume una sola vez."
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  placeholder="Pega el token firmado del ciudadano"
                  obligatorio
                />
                <Campo
                  etiqueta="Placa verificada"
                  ayuda="Debe coincidir con el vehículo del trámite."
                  value={placa}
                  onChange={(e) => setPlaca(e.target.value.toUpperCase())}
                  placeholder="PDA-1005"
                  obligatorio
                />
                <Selector
                  etiqueta="Sede RTV"
                  value={sedeId}
                  onChange={(e) => setSedeId(e.target.value)}
                >
                  {SEDES.map((sede) => (
                    <option key={sede.id} value={sede.id}>
                      {sede.nombre}
                    </option>
                  ))}
                </Selector>
                <Boton
                  type="submit"
                  variante="primario"
                  cargando={enviandoCheckin}
                  className="w-full"
                >
                  <QrCode />
                  Registrar check-in RTV
                </Boton>
              </form>
            ) : (
              <Aviso tono="info" titulo="Vista de solo lectura">
                Tu sesión actual no tiene rol de operador RTV. Ingresa como{" "}
                <span className="font-mono text-xs text-texto">rtv1</span> o{" "}
                <span className="font-mono text-xs text-texto">operador.mixto</span> para registrar
                check-in y leer resultados de línea.
              </Aviso>
            )}
          </Tarjeta>

          <Aviso tono="neutro" titulo="Lectura directa sin digitación">
            El operador no digita resultados ni defectos: al pulsar{" "}
            <strong className="text-texto">Recibir resultado</strong>, el sistema toma la lectura
            automática de los equipos de línea.
          </Aviso>
        </aside>
      </div>
    </div>
  );
}
