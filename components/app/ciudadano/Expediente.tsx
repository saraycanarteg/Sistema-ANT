"use client";

import { useEffect } from "react";
import { useParams } from "next/navigation";
import { ArrowRight, CalendarDays, CarFront, CircleCheck, FileText, MapPin, RefreshCw } from "lucide-react";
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
  const directa = accion && accion.href !== `/tramite/${t.id}` ? accion : null;
  const bloqueo = p?.items.find((i) => i.concepto === "bloqueo" && i.estado === "pendiente");

  return (
    <>
      <EncabezadoPagina
        titulo={t.placa}
        estado={<EstadoInsignia estado={t.estado} />}
        descripcion={`${TIPO_ETIQUETA[t.tipo]} · ${MUNICIPIOS[t.municipioId].nombre}`}
        migas={[{ etiqueta: "Mis trámites", href: "/tramites" }, { etiqueta: t.placa }]}
      />

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="flex min-w-0 flex-col gap-10">
        <div className="panel px-5 py-5">
          <ProgresoTramite estado={t.estado} exento={p ? !p.requiereRtv : false} />
        </div>

        {consultar && (
          <section aria-labelledby="titulo-deudas">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 id="titulo-deudas" className="text-base font-semibold">
                Lo que debes, por entidad
              </h2>
              <Boton variante="fantasma" onClick={recargarPre} cargando={pre.cargando}>
                <RefreshCw aria-hidden />
                Volver a consultar
              </Boton>
            </div>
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
                <div className="overflow-hidden rounded-lg border border-borde bg-white">
                  <ul className="divide-y divide-borde">
                    {p.items.map((i, n) => (
                      <ItemFuente key={`${i.concepto}-${i.fuente}-${n}`} item={i} />
                    ))}
                  </ul>
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-borde bg-superficie px-4 py-4">
                    <div>
                      <p className="text-[13px] text-texto-suave">Total a pagar</p>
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
              </div>
            )}
          </section>
        )}

        {!consultar && (
          <Aviso tono="exito" icono={<CircleCheck />} titulo="Pago verificado">
            Tus valores quedaron pagados en una sola orden.{" "}
            <a href={`/tramite/${t.id}/pago`} className="font-semibold text-celeste hover:underline">
              Ver recibo
            </a>
          </Aviso>
        )}

        {/* El documento solo existe con el acuse del registro nacional, es decir, ya matriculado. */}
        {t.estado === "matriculado" && (
          <Aviso tono="exito" icono={<FileText />} titulo="Tu matrícula está emitida">
            El registro nacional confirmó tu matrícula.{" "}
            <a
              href={`/documentos/matricula/${t.id}`}
              target="_blank"
              rel="noopener"
              className="font-semibold text-celeste hover:underline"
            >
              Ver e imprimir el documento
            </a>
          </Aviso>
        )}

        <section aria-labelledby="titulo-historial">
          <h2 id="titulo-historial" className="mb-4 text-base font-semibold">
            Historial
          </h2>
          <ol className="flex flex-col">
            {[...t.historial].reverse().map((h, i, lista) => (
              <li key={`${h.estado}-${h.en}-${i}`} className="relative flex gap-3 pb-5 last:pb-0">
                {i < lista.length - 1 && <span aria-hidden className="absolute top-4 bottom-0 left-[5px] w-px bg-borde" />}
                <span aria-hidden className={`relative mt-1.5 size-[11px] shrink-0 rounded-full ${i === 0 ? "bg-celeste" : "bg-celeste-medio"}`} />
                <div>
                  <p className="font-medium">{ESTADO_INFO[h.estado].etiqueta}</p>
                  <p className="text-[13px] text-texto-suave">
                    {formatoFecha(h.en, true)} · {h.actor}
                    {h.motivo && ` · ${h.motivo}`}
                  </p>
                </div>
              </li>
            ))}
          </ol>
        </section>
      </div>

        {/* Columna lateral: propiedades del trámite (como en Notion) y el siguiente paso. */}
        <aside className="order-first flex flex-col gap-4 lg:sticky lg:top-6 lg:order-none lg:self-start">
          <section className={`rounded-xl p-5 ${bloqueo ? "bg-rojo-claro" : "bg-celeste-claro"}`}>
            <p className={`rotulo ${bloqueo ? "text-rojo" : "text-celeste-oscuro"}`}>Qué sigue</p>
            <p className="mt-2 font-heading text-lg leading-snug">{info.ayuda}</p>
            <p className="mt-2 text-[13px] text-texto-suave">
              Le toca a: <span className="font-semibold text-texto">{bloqueo ? bloqueo.entidad : info.responsable}</span>
            </p>
            {directa && (
              <BotonEnlace href={directa.href} className="group mt-4 w-full">
                {directa.etiqueta}
                <ArrowRight aria-hidden className="transition-transform group-hover:translate-x-0.5" />
              </BotonEnlace>
            )}
          </section>
          <Tarjeta titulo="Detalles">
            <dl>
              <Dato etiqueta="Placa" icono={<CarFront aria-hidden />} valor={t.placa} mono />
              <Dato etiqueta="Trámite" icono={<FileText aria-hidden />} valor={TIPO_ETIQUETA[t.tipo]} />
              <Dato etiqueta="Municipio" icono={<MapPin aria-hidden />} valor={MUNICIPIOS[t.municipioId].nombre} />
              <Dato etiqueta="Iniciado" icono={<CalendarDays aria-hidden />} valor={formatoFecha(t.creadoEn, true)} />
            </dl>
          </Tarjeta>
        </aside>
      </div>
    </>
  );
}
