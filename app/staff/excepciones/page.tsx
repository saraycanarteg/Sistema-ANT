"use client";

import { useState } from "react";
import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FileWarning,
  PlusCircle,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { Aviso } from "@/components/app/Aviso";
import { Boton } from "@/components/app/Boton";
import { AreaTexto, Campo, Selector } from "@/components/app/Campo";
import { Dialogo } from "@/components/app/Dialogo";
import { Insignia } from "@/components/app/Insignia";
import { useNotificar } from "@/components/app/Notificaciones";
import {
  AvisoError,
  Cargando,
  EncabezadoPagina,
  formatoFecha,
  Tarjeta,
  Vacio,
} from "@/components/app/Pagina";
import { useSesion } from "@/components/app/SesionProvider";
import { StatCards, TONO_ICONO, type Stat } from "@/components/app/StatCards";
import type { TonoEstado } from "@/components/app/estados";
import { aErrorApi, type ErrorApi, pedir } from "@/lib/api/cliente";
import { useCarga } from "@/lib/api/useCarga";
import { type Excepcion, TIPOS_EXCEPCION, type TipoExcepcion } from "@/lib/contracts";

interface ExcepcionItem extends Excepcion {
  revisadaPor?: string | null;
  revisadaEn?: string | null;
  observacionAuditoria?: string | null;
}

interface ListaExcepcionesResponse {
  items: ExcepcionItem[];
}

const ETIQUETA_TIPO: Record<TipoExcepcion, string> = {
  anulacion_matricula: "Anulación de matrícula",
  reapertura_cupos: "Reapertura de cupos",
  atencion_fuera_horario: "Atención fuera de horario",
};

const ESTADO_EXCEPCION: Record<Excepcion["estado"], { texto: string; tono: TonoEstado }> = {
  pendiente: { texto: "Pendiente", tono: "aviso" },
  aprobada: { texto: "Aprobada (2/2)", tono: "exito" },
  rechazada: { texto: "Rechazada", tono: "error" },
  vencida: { texto: "Vencida", tono: "neutro" },
};

export default function StaffExcepcionesPage() {
  const { tieneRol } = useSesion();
  const notificar = useNotificar();
  const { datos, error, cargando, recargar } = useCarga(
    () => pedir<ListaExcepcionesResponse>("GET", "/api/excepciones"),
    "excepciones-lista",
  );

  const [errorAccion, setErrorAccion] = useState<ErrorApi | null>(null);
  const [tipo, setTipo] = useState<TipoExcepcion>("anulacion_matricula");
  const [tramiteId, setTramiteId] = useState("");
  const [motivo, setMotivo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [procesandoId, setProcesandoId] = useState<string | null>(null);
  const [revisandoItem, setRevisandoItem] = useState<ExcepcionItem | null>(null);
  const [observacion, setObservacion] = useState("");
  const [enviandoRevision, setEnviandoRevision] = useState(false);

  const esSupervisor = tieneRol("supervisor");
  const esAuditor = tieneRol("auditor");
  const puedeSolicitar = tieneRol("ventanilla", "supervisor");
  const mostrarColumnaAccion = esSupervisor || esAuditor;
  const items = datos?.items ?? [];

  const pendientes = items.filter((i) => i.estado === "pendiente").length;
  const aprobadas = items.filter((i) => i.estado === "aprobada").length;
  const cerradasSinAprobar = items.filter(
    (i) => i.estado === "rechazada" || i.estado === "vencida",
  ).length;

  const stats: Stat[] = [
    {
      key: "total",
      label: "Tickets totales",
      value: items.length,
      hint: "Todos con rastro en bitácora",
      icon: ShieldCheck,
      tone: TONO_ICONO.celeste,
    },
    {
      key: "pendientes",
      label: "Pendientes",
      value: pendientes,
      hint: "Esperando firmas de 2 supervisores",
      icon: Clock,
      tone: TONO_ICONO.amarillo,
    },
    {
      key: "aprobadas",
      label: "Aprobadas (2/2)",
      value: aprobadas,
      hint: "Vigencia máxima de 24 horas",
      icon: CheckCircle2,
      tone: TONO_ICONO.verde,
    },
    {
      key: "rechazadas",
      label: "Rechazadas / vencidas",
      value: cerradasSinAprobar,
      hint: "Cerradas sin ejecución",
      icon: XCircle,
      tone: TONO_ICONO.rojo,
    },
  ];

  async function handleCrear(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorAccion(null);
    setEnviando(true);
    try {
      const creada = await pedir<Excepcion>("POST", "/api/excepciones", {
        tipo,
        tramiteId: tramiteId.trim() ? tramiteId.trim() : null,
        motivo: motivo.trim(),
      });
      setTramiteId("");
      setMotivo("");
      notificar(`Ticket ${creada.id.slice(0, 8)} creado. Requiere 2 supervisores distintos.`);
      await recargar();
    } catch (err) {
      setErrorAccion(aErrorApi(err));
    } finally {
      setEnviando(false);
    }
  }

  async function handleResolver(id: string, decision: "aprobar" | "rechazar") {
    setErrorAccion(null);
    setProcesandoId(id);
    try {
      const actualizada = await pedir<Excepcion>(
        "POST",
        `/api/excepciones/${encodeURIComponent(id)}/aprobar`,
        { decision },
      );
      if (decision === "rechazar") {
        notificar(`Excepción ${id.slice(0, 8)} rechazada.`, "info");
      } else if (actualizada.estado === "aprobada") {
        notificar(`Excepción ${id.slice(0, 8)} aprobada con doble firma (2/2).`);
      } else {
        notificar(
          `Primera aprobación registrada (${actualizada.aprobadores.length}/2). Falta un segundo supervisor.`,
          "info",
        );
      }
      await recargar();
    } catch (err) {
      setErrorAccion(aErrorApi(err));
    } finally {
      setProcesandoId(null);
    }
  }

  async function handleRegistrarRevision(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!revisandoItem) return;
    setErrorAccion(null);
    setEnviandoRevision(true);
    try {
      await pedir<ExcepcionItem>(
        "POST",
        `/api/excepciones/${encodeURIComponent(revisandoItem.id)}/revisar`,
        { observacion: observacion.trim() },
      );
      notificar(`Revisión de auditoría registrada en ticket ${revisandoItem.id.slice(0, 8)}.`);
      setRevisandoItem(null);
      setObservacion("");
      await recargar();
    } catch (err) {
      setErrorAccion(aErrorApi(err));
    } finally {
      setEnviandoRevision(false);
    }
  }

  function renderEstadoAuditoria(item: ExcepcionItem) {
    if (item.revisadaPor) {
      return (
        <div className="space-y-0.5">
          <Insignia tono="exito">Revisada</Insignia>
          <div className="font-mono text-[11px] text-texto-suave">{item.revisadaPor}</div>
        </div>
      );
    }
    if (item.estado === "aprobada") {
      return <Insignia tono="aviso">Pendiente</Insignia>;
    }
    return <span className="text-texto-suave">—</span>;
  }

  function renderAccionFila(item: ExcepcionItem, ocupado: boolean) {
    if (esSupervisor && item.estado === "pendiente") {
      return (
        <div className="flex justify-end gap-1.5">
          <Boton
            variante="primario"
            onClick={() => void handleResolver(item.id, "aprobar")}
            cargando={ocupado}
            className="min-h-8 px-2.5 py-1 text-xs"
          >
            <CheckCircle2 />
            Aprobar
          </Boton>
          <Boton
            variante="peligro"
            onClick={() => void handleResolver(item.id, "rechazar")}
            cargando={ocupado}
            className="min-h-8 px-2.5 py-1 text-xs"
          >
            <XCircle />
            Rechazar
          </Boton>
        </div>
      );
    }
    if (esAuditor && item.estado === "aprobada" && !item.revisadaPor) {
      return (
        <Boton
          variante="contorno"
          onClick={() => {
            setObservacion("");
            setRevisandoItem(item);
          }}
          className="min-h-8 px-2.5 py-1 text-xs"
        >
          <ClipboardCheck />
          Revisar (24 h)
        </Boton>
      );
    }
    return <span className="text-xs text-texto-suave">—</span>;
  }

  const errorMostrar = errorAccion ?? error;

  return (
    <div className="space-y-6">
      <EncabezadoPagina
        titulo="Excepciones controladas"
        descripcion="Reemplazan los turnos manuales: exigen motivo justificado, vigencia de 24 horas y doble aprobación de supervisores distintos del solicitante."
        estado={
          <Insignia tono={pendientes > 0 ? "aviso" : "exito"}>
            {pendientes > 0 ? `${pendientes} pendientes` : "Al día"}
          </Insignia>
        }
        accion={
          <Boton variante="contorno" onClick={() => void recargar()} cargando={cargando}>
            <RefreshCw />
            Recargar lista
          </Boton>
        }
      />

      {errorMostrar && (
        <AvisoError
          error={errorMostrar}
          reintentar={errorMostrar === error ? () => void recargar() : undefined}
        />
      )}

      <StatCards stats={stats} />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-start">
        <Tarjeta titulo="Tickets registrados" icono={<ShieldCheck className="text-celeste" />}>
          {cargando ? (
            <Cargando texto="Cargando tickets de excepción…" />
          ) : items.length === 0 ? (
            <Vacio titulo="Sin excepciones registradas" icono={<FileWarning />}>
              Cuando alguien solicite una anulación de matrícula o reapertura de cupos aparecerá
              aquí para revisión por dos supervisores.
            </Vacio>
          ) : (
            <div className="-mx-5 overflow-x-auto md:-mx-6">
              <table className="w-full min-w-[700px] border-collapse text-left text-sm">
                <thead>
                  <tr className="table-head">
                    <th className="py-2.5 pr-3 pl-5 md:pl-6">Ticket / Tipo</th>
                    <th className="px-3 py-2.5">Trámite y motivo</th>
                    <th className="px-3 py-2.5">Solicitante</th>
                    <th className="px-3 py-2.5">Firmas</th>
                    <th className="px-3 py-2.5">Estado</th>
                    <th className="px-3 py-2.5">Auditoría 24 h</th>
                    <th className="px-3 py-2.5">Vence</th>
                    {mostrarColumnaAccion && (
                      <th className="py-2.5 pr-5 pl-3 text-right md:pr-6">Acción</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-borde">
                  {items.map((item) => {
                    const est = ESTADO_EXCEPCION[item.estado];
                    const ocupado = procesandoId === item.id;
                    return (
                      <tr key={item.id} className="transition-colors hover:bg-superficie/70">
                        <td className="py-3 pr-3 pl-5 md:pl-6">
                          <div className="font-medium text-texto">{ETIQUETA_TIPO[item.tipo]}</div>
                          <div className="font-mono text-xs text-texto-suave">
                            {item.id.slice(0, 8)}
                          </div>
                        </td>
                        <td className="max-w-xs px-3 py-3">
                          {item.tramiteId && (
                            <div className="font-mono text-xs text-celeste-oscuro">
                              {item.tramiteId}
                            </div>
                          )}
                          <p className="text-xs leading-relaxed text-texto-suave">{item.motivo}</p>
                        </td>
                        <td className="px-3 py-3 font-mono text-xs text-texto">
                          {item.solicitanteId}
                        </td>
                        <td className="px-3 py-3 text-xs">
                          <div className="font-mono font-semibold text-texto">
                            {item.aprobadores.length}/2
                          </div>
                          {item.aprobadores.length > 0 && (
                            <div className="font-mono text-[11px] text-texto-suave">
                              {item.aprobadores.join(", ")}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          <Insignia tono={est.tono}>{est.texto}</Insignia>
                        </td>
                        <td className="px-3 py-3 text-xs">{renderEstadoAuditoria(item)}</td>
                        <td className="px-3 py-3 text-xs whitespace-nowrap text-texto-suave">
                          {formatoFecha(item.venceEn, true)}
                        </td>
                        {mostrarColumnaAccion && (
                          <td className="py-3 pr-5 pl-3 text-right md:pr-6">
                            {renderAccionFila(item, ocupado)}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Tarjeta>

        <aside className="space-y-4">
          <Tarjeta titulo="Nueva solicitud" icono={<PlusCircle className="text-celeste" />}>
            {puedeSolicitar ? (
              <form onSubmit={handleCrear} className="space-y-4">
                <Selector
                  etiqueta="Tipo de excepción"
                  value={tipo}
                  onChange={(e) => setTipo(e.target.value as TipoExcepcion)}
                >
                  {TIPOS_EXCEPCION.map((t) => (
                    <option key={t} value={t}>
                      {ETIQUETA_TIPO[t]}
                    </option>
                  ))}
                </Selector>

                <Campo
                  etiqueta="ID de trámite"
                  ayuda="Opcional; obligatorio si es anulación de matrícula."
                  value={tramiteId}
                  onChange={(e) => setTramiteId(e.target.value)}
                  placeholder="tramite-1"
                />

                <AreaTexto
                  etiqueta="Motivo justificado"
                  ayuda="Mínimo 10 caracteres. Queda en la bitácora."
                  value={motivo}
                  onChange={(e) => setMotivo(e.target.value)}
                  placeholder="Describe la causa operativa o documental que respalda la excepción…"
                  minLength={10}
                  obligatorio
                />

                <Boton type="submit" variante="primario" cargando={enviando} className="w-full">
                  <PlusCircle />
                  Crear ticket de excepción
                </Boton>
              </form>
            ) : (
              <Aviso tono="info" titulo="Vista de auditoría">
                El rol auditor no aprueba excepciones ni las crea desde aquí: solo abre anulaciones
                de matrícula desde Conciliación. Registra la revisión posterior obligatoria (≤ 24 h)
                sobre cada excepción aprobada (2/2), salvo las que abrió él mismo.
              </Aviso>
            )}
          </Tarjeta>

          <Aviso tono="aviso" titulo="Regla contra autoaprobación">
            Quien crea el ticket no puede aprobarlo. Se requieren firmas de{" "}
            <strong className="text-texto">dos supervisores distintos</strong> antes de 24 horas y
            revisión posterior de un <strong className="text-texto">auditor</strong> independiente.
          </Aviso>
        </aside>
      </div>

      <Dialogo
        abierto={revisandoItem !== null}
        titulo="Registrar revisión de auditoría (≤ 24 h)"
        alCerrar={() => setRevisandoItem(null)}
      >
        <form onSubmit={handleRegistrarRevision} className="space-y-4">
          <p className="text-sm text-texto-suave">
            Ticket{" "}
            <span className="font-mono font-medium text-texto">
              {revisandoItem?.id.slice(0, 8)}
            </span>{" "}
            — quedará constancia inmutable en la bitácora de auditoría.
          </p>
          <AreaTexto
            etiqueta="Observación de auditoría"
            ayuda="Mínimo 5 caracteres."
            value={observacion}
            onChange={(e) => setObservacion(e.target.value)}
            placeholder="Verificado respaldo documental, firmas de dos supervisores y ausencia de conflicto de interés…"
            minLength={5}
            obligatorio
          />
          <div className="flex justify-end gap-2">
            <Boton
              type="button"
              variante="contorno"
              onClick={() => setRevisandoItem(null)}
              disabled={enviandoRevision}
            >
              Cancelar
            </Boton>
            <Boton type="submit" variante="primario" cargando={enviandoRevision}>
              <ClipboardCheck />
              Confirmar revisión
            </Boton>
          </div>
        </form>
      </Dialogo>
    </div>
  );
}
