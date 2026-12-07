"use client";

import Link from "next/link";
import { ArrowRight, FilePlus2 } from "lucide-react";
import { BotonEnlace } from "@/components/app/Boton";
import { ESTADO_INFO, siguienteAccion } from "@/components/app/estados";
import { EstadoInsignia } from "@/components/app/Insignia";
import { AvisoError, Cargando, EncabezadoPagina, formatoFecha, Vacio } from "@/components/app/Pagina";
import { useSesion } from "@/components/app/SesionProvider";
import { api } from "@/lib/api";
import { useCarga } from "@/lib/api/useCarga";
import { MUNICIPIOS, TIPOS_TRAMITE } from "@/lib/contracts";

export const TIPO_ETIQUETA: Record<(typeof TIPOS_TRAMITE)[number], string> = {
  renovacion: "Renovación anual",
  compra_venta: "Compra-venta",
  vehiculo_nuevo: "Vehículo nuevo",
};

export function MisTramites() {
  const { sesion } = useSesion();
  const { datos, error, cargando, recargar } = useCarga(api.tramites.mis);

  return (
    <>
      <EncabezadoPagina
        titulo="Mis trámites"
        descripcion={`Hola, ${sesion?.nombre}. Aquí ves cada trámite, en qué paso está y qué te toca hacer.`}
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
        <Vacio titulo="Aún no tienes trámites">
          Empieza con la placa o el VIN de tu vehículo. <Link href="/tramite/nuevo" className="font-medium text-azul underline">Iniciar trámite</Link>
        </Vacio>
      )}
      {datos && datos.length > 0 && (
        <ul className="grid gap-3 lg:grid-cols-2">
          {datos.map((t) => {
            const accion = siguienteAccion(t.estado, t.id, null);
            return (
              <li key={t.id} className="panel flex flex-col gap-3 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-mono text-lg font-semibold tracking-wide">{t.placa}</p>
                    <p className="text-sm text-texto-suave">
                      {TIPO_ETIQUETA[t.tipo]} · {MUNICIPIOS[t.municipioId].nombre}
                    </p>
                  </div>
                  <EstadoInsignia estado={t.estado} />
                </div>
                <p className="text-sm text-texto-suave">{ESTADO_INFO[t.estado].ayuda}</p>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-borde pt-3">
                  <span className="text-xs text-texto-suave">Actualizado el {formatoFecha(t.actualizadoEn, true)}</span>
                  <div className="flex gap-2">
                    <BotonEnlace href={`/tramite/${t.id}`} variante="contorno">
                      Ver expediente
                    </BotonEnlace>
                    {accion && accion.href !== `/tramite/${t.id}` && (
                      <BotonEnlace href={accion.href}>
                        {accion.etiqueta}
                        <ArrowRight aria-hidden />
                      </BotonEnlace>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
