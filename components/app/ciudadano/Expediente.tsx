"use client";

import { useEffect } from "react";
import { useParams } from "next/navigation";
import { ArrowRight, CircleCheck, RefreshCw } from "lucide-react";
import { Aviso } from "@/components/app/Aviso";
import { Boton, BotonEnlace } from "@/components/app/Boton";
import { ESTADO_INFO, siguienteAccion, usd } from "@/components/app/estados";
import { EstadoInsignia } from "@/components/app/Insignia";
import { ItemFuente } from "@/components/app/ItemFuente";
import { AvisoError, Cargando, Dato, EncabezadoPagina, formatoFecha, Tarjeta } from "@/components/app/Pagina";
import { ProgresoTramite } from "@/components/app/ProgresoTramite";
import { api } from "@/lib/api";
import { useCarga } from "@/lib/api/useCarga";
import { MUNICIPIOS, type EstadoTramite } from "@/lib/contracts";
import { TIPO_ETIQUETA } from "./MisTramites";

const REINTENTO_MS = 10_000;
const ANTES_DEL_PAGO: EstadoTramite[] = ["iniciado", "prevalidacion_pendiente", "bloqueado", "prevalidado"];

/** Expediente: estado, quién tiene la pelota, qué sigue, prevalidación por fuente e historial. */
export function Expediente() {
  const { id } = useParams<{ id: string }>();
  const tramite = useCarga(() => api.tramites.get(id), id);
  const t = tramite.datos;
  const consultar = t !== null && ANTES_DEL_PAGO.includes(t.estado);
  const pre = useCarga(() => (consultar ? api.pagos.prevalidar(id) : Promise.resolve(null)), `${id}:${consultar}`);
  const p = pre.datos;
  const recargarTramite = tramite.recargar;
  const recargarPre = pre.recargar;

  // La prevalidación mueve el estado del trámite: al llegar, se vuelve a leer el trámite.
  useEffect(() => {
    if (p) recargarTramite();
  }, [p, recargarTramite]);

  // Una fuente sin respuesta se vuelve a consultar sola cada 10 s (nunca cuenta como "sin deuda").
  useEffect(() => {
    if (!p?.haySinRespuesta) return;
    const t = setTimeout(recargarPre, REINTENTO_MS);
    return () => clearTimeout(t);
  }, [p, recargarPre]);

  if (tramite.error) return <AvisoError error={tramite.error} reintentar={tramite.recargar} />;
  if (!t) return <Cargando texto="Cargando el expediente…" />;

  const info = ESTADO_INFO[t.estado];
  const accion = siguienteAccion(t.estado, t.id, t.turnoId);
  const bloqueo = p?.items.find((i) => i.concepto === "bloqueo" && i.estado === "pendiente");

  return (
    <>
      <EncabezadoPagina
        titulo={`Trámite ${t.placa}`}
        estado={<EstadoInsignia estado={t.estado} />}
        descripcion={`${TIPO_ETIQUETA[t.tipo]} · ${MUNICIPIOS[t.municipioId].nombre}`}
        migas={[{ etiqueta: "Mis trámites", href: "/tramites" }, { etiqueta: t.placa }]}
        accion={
          accion &&
          accion.href !== `/tramite/${t.id}` && (
            <BotonEnlace href={accion.href}>
              {accion.etiqueta}
              <ArrowRight aria-hidden />
            </BotonEnlace>
          )
        }
      />

      <div className="flex flex-col gap-5">
        <Tarjeta>
          <ProgresoTramite estado={t.estado} exento={p ? !p.requiereRtv : false} />
        </Tarjeta>

        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
          <div className="flex flex-col gap-5">
            {consultar && (
              <Tarjeta
                titulo="Lo que debes, por entidad"
                acento={bloqueo ? "rojo" : p?.haySinRespuesta ? "amarillo" : "azul"}
                accion={
                  <Boton variante="fantasma" onClick={recargarPre} cargando={pre.cargando}>
                    <RefreshCw aria-hidden />
                    Volver a consultar
                  </Boton>
                }
              >
                {pre.error && <AvisoError error={pre.error} reintentar={recargarPre} />}
                {!p && !pre.error && <Cargando texto="Consultando al SRI, la ANT, tu municipio y la prefectura…" />}
                {p && (
                  <div className="flex flex-col gap-4">
                    {bloqueo && (
                      <Aviso tono="error" titulo={`Bloqueo vigente: ${bloqueo.entidad}`}>
                        {bloqueo.detalle}. {bloqueo.siguientePaso}
                      </Aviso>
                    )}
                    {p.haySinRespuesta && (
                      <Aviso tono="aviso" titulo="Una entidad no respondió">
                        No damos el valor por cero: volvemos a consultar cada 10 segundos y te avisamos cuando
                        responda. Puedes cerrar esta pantalla.
                      </Aviso>
                    )}
                    <ul className="flex flex-col gap-2">
                      {p.items.map((i, n) => (
                        <ItemFuente key={`${i.concepto}-${i.fuente}-${n}`} item={i} />
                      ))}
                    </ul>
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-superficie px-4 py-3">
                      <div>
                        <p className="font-mono text-[11px] tracking-wide text-texto-suave uppercase">Total a pagar</p>
                        <p className="font-heading text-2xl tabular-nums">{usd(p.totalUsd)}</p>
                        <p className="text-xs text-texto-suave">Consultado el {formatoFecha(p.consultadoEn, true)}</p>
                      </div>
                      {t.estado === "prevalidado" && (
                        <BotonEnlace href={`/tramite/${t.id}/pago`}>
                          Pagar en una sola orden
                          <ArrowRight aria-hidden />
                        </BotonEnlace>
                      )}
                    </div>
                  </div>
                )}
              </Tarjeta>
            )}

            {!consultar && (
              <Aviso tono="exito" icono={<CircleCheck />} titulo="Pago verificado">
                Tus valores quedaron pagados en una sola orden.{" "}
                <a href={`/tramite/${t.id}/pago`} className="font-medium text-azul underline">
                  Ver recibo
                </a>
              </Aviso>
            )}

            <Tarjeta titulo="Historial">
              <ol className="relative flex flex-col gap-4 border-l-2 border-borde pl-5">
                {[...t.historial].reverse().map((h, i) => (
                  <li key={`${h.estado}-${h.en}-${i}`} className="relative">
                    <span aria-hidden className={`absolute top-1.5 -left-[27px] size-3 rounded-full border-2 border-white ${i === 0 ? "bg-azul" : "bg-borde-fuerte"}`} />
                    <p className="font-medium">{ESTADO_INFO[h.estado].etiqueta}</p>
                    <p className="text-xs text-texto-suave">
                      {formatoFecha(h.en, true)} · {h.actor}
                      {h.motivo && ` · ${h.motivo}`}
                    </p>
                  </li>
                ))}
              </ol>
            </Tarjeta>
          </div>

          <div className="flex flex-col gap-5">
            <Tarjeta titulo="Qué sigue" acento="verde">
              <p className="text-texto">{info.ayuda}</p>
              <dl className="mt-4 grid gap-2">
                <Dato etiqueta="Le toca a" valor={bloqueo ? bloqueo.entidad : info.responsable} />
                <Dato etiqueta="Placa" valor={t.placa} mono />
                <Dato etiqueta="Iniciado" valor={formatoFecha(t.creadoEn, true)} />
              </dl>
              {accion && accion.href !== `/tramite/${t.id}` && (
                <BotonEnlace href={accion.href} className="mt-4 w-full">
                  {accion.etiqueta}
                  <ArrowRight aria-hidden />
                </BotonEnlace>
              )}
            </Tarjeta>
          </div>
        </div>
      </div>
    </>
  );
}
