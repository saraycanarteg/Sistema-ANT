"use client";

import Link from "next/link";
import { ArrowRight, CalendarCheck2, CarFront, FilePlus2, OctagonAlert, ReceiptText } from "lucide-react";
import { BotonEnlace } from "@/components/app/Boton";
import { ESTADO_INFO, siguienteAccion } from "@/components/app/estados";
import { EstadoInsignia } from "@/components/app/Insignia";
import { AvisoError, Cargando, EncabezadoPagina, formatoFecha, Vacio } from "@/components/app/Pagina";
import { useSesion } from "@/components/app/SesionProvider";
import { StatCards, TONO_ICONO } from "@/components/app/StatCards";
import { api } from "@/lib/api";
import { useCarga } from "@/lib/api/useCarga";
import { MUNICIPIOS, TIPOS_TRAMITE } from "@/lib/contracts";

export const TIPO_ETIQUETA: Record<(typeof TIPOS_TRAMITE)[number], string> = {
  renovacion: "Renovación anual",
  compra_venta: "Compra-venta",
  vehiculo_nuevo: "Vehículo nuevo",
};

// Columnas de la vista de tabla (desde md); en el teléfono cada fila se apila.
const COLUMNAS = "md:grid md:grid-cols-[8rem_minmax(0,1fr)_11rem_12rem] md:items-center md:gap-4";

export function MisTramites() {
  const { sesion } = useSesion();
  const { datos, error, cargando, recargar } = useCarga(api.tramites.mis);
  const nombre = sesion?.nombre.split(" ")[0];

  return (
    <>
      <EncabezadoPagina
        titulo="Mis trámites"
        descripcion={`Hola${nombre ? `, ${nombre}` : ""}. Cada trámite, en qué paso está y qué te toca hacer.`}
        accion={
          <BotonEnlace href="/tramite/nuevo">
            <FilePlus2 aria-hidden />
            Nuevo trámite
          </BotonEnlace>
        }
      />
      {cargando && !datos && <Cargando />}
      {error && <AvisoError error={error} reintentar={recargar} />}
      {datos?.length === 0 && (
        <Vacio titulo="Aún no tienes trámites" icono={<CarFront />}>
          Empieza con la placa o el VIN de tu vehículo.{" "}
          <Link href="/tramite/nuevo" className="font-semibold text-celeste hover:underline">
            Iniciar trámite
          </Link>
        </Vacio>
      )}
      {datos && datos.length > 0 && (
        <div className="mb-6">
          <StatCards
            stats={[
              { key: "curso", label: "En curso", value: datos.filter((t) => !["matriculado", "anulado"].includes(t.estado)).length, hint: "Trámites abiertos", icon: CarFront, tone: TONO_ICONO.celeste },
              { key: "pagar", label: "Por pagar", value: datos.filter((t) => t.estado === "prevalidado").length, hint: "Con la orden lista", icon: ReceiptText, tone: TONO_ICONO.amarillo },
              { key: "turno", label: "Con turno", value: datos.filter((t) => t.estado === "turno_reservado").length, hint: "Revisa día y hora", icon: CalendarCheck2, tone: TONO_ICONO.verde },
              { key: "bloqueo", label: "Detenidos", value: datos.filter((t) => ["bloqueado", "rtv_rechazada"].includes(t.estado)).length, hint: "Necesitan otra entidad", icon: OctagonAlert, tone: TONO_ICONO.rojo },
            ]}
          />
        </div>
      )}
      {datos && datos.length > 0 && (
        <div className="animate-in overflow-hidden rounded-lg border border-borde bg-white duration-500 fill-mode-both fade-in slide-in-from-bottom-2 [animation-delay:200ms]">
          <div aria-hidden className={`hidden border-b border-borde bg-superficie px-4 py-2.5 text-xs font-medium text-texto-suave ${COLUMNAS}`}>
            <span>Placa</span>
            <span>Trámite</span>
            <span>Estado</span>
            <span className="text-right">Siguiente paso</span>
          </div>
          <ul className="divide-y divide-borde">
            {datos.map((t) => {
              const accion = siguienteAccion(t.estado, t.id, null);
              const directa = accion && accion.href !== `/tramite/${t.id}`;
              return (
                <li key={t.id} className={`flex flex-col gap-3 px-4 py-4 transition-colors duration-100 hover:bg-superficie md:py-3 ${COLUMNAS}`}>
                  <Link href={`/tramite/${t.id}`} className="w-fit rounded border border-borde bg-white px-2 py-0.5 font-mono text-[14px] font-semibold tracking-wide transition-colors hover:border-celeste hover:text-celeste">
                    {t.placa}
                  </Link>
                  <div className="min-w-0">
                    <p className="font-medium">
                      {TIPO_ETIQUETA[t.tipo]} <span className="font-normal text-texto-suave">· {MUNICIPIOS[t.municipioId].nombre}</span>
                    </p>
                    <p className="truncate text-[13px] text-texto-suave">{ESTADO_INFO[t.estado].ayuda}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 md:flex-col md:items-start">
                    <EstadoInsignia estado={t.estado} />
                    <span className="text-xs text-texto-suave">{formatoFecha(t.actualizadoEn, true)}</span>
                  </div>
                  <div className="flex md:justify-end">
                    {directa ? (
                      <BotonEnlace href={accion.href} variante="secundario">
                        {accion.etiqueta}
                        <ArrowRight aria-hidden />
                      </BotonEnlace>
                    ) : (
                      <BotonEnlace href={`/tramite/${t.id}`} variante="contorno">
                        Ver expediente
                      </BotonEnlace>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </>
  );
}
