"use client";

import { useParams } from "next/navigation";
import {
  BadgeCheck,
  CalendarDays,
  CarFront,
  FileCheck2,
  Hash,
  MapPin,
  Printer,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import { Aviso } from "@/components/app/Aviso";
import { Boton, BotonEnlace } from "@/components/app/Boton";
import { Insignia } from "@/components/app/Insignia";
import {
  AvisoError,
  Cargando,
  Dato,
  EncabezadoPagina,
  formatoFecha,
  Tarjeta,
} from "@/components/app/Pagina";
import { ErrorApi } from "@/lib/api";
import { useCarga } from "@/lib/api/useCarga";
import {
  MUNICIPIOS,
  type Matricula,
  type Tramite,
  type Vehiculo,
} from "@/lib/contracts";

interface DocumentoMatriculaRespuesta {
  matricula: Matricula;
  vehiculo: Vehiculo | null;
  tramite: Tramite | null;
}

async function cargarDocumento(id: string): Promise<DocumentoMatriculaRespuesta> {
  const res = await fetch(`/api/registro/documento/${encodeURIComponent(id)}`);
  const datos = await res.json().catch(() => null);
  if (!res.ok) {
    const error = datos?.error;
    throw new ErrorApi(
      error?.codigo ?? "ERROR_INTERNO",
      error?.mensaje ?? "No se pudo cargar el documento de matrícula",
      res.status,
    );
  }
  return datos as DocumentoMatriculaRespuesta;
}

export function DocumentoMatricula() {
  const { id } = useParams<{ id: string }>();
  const carga = useCarga(() => cargarDocumento(id), id);

  if (carga.error) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        <AvisoError error={carga.error} reintentar={carga.recargar} />
      </main>
    );
  }

  if (!carga.datos) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        <Cargando texto="Cargando documento de matrícula…" />
      </main>
    );
  }

  const { matricula, vehiculo, tramite } = carga.datos;
  let municipio = "—";
  if (vehiculo) {
    municipio = MUNICIPIOS[vehiculo.municipioId].nombre;
  } else if (tramite) {
    municipio = MUNICIPIOS[tramite.municipioId].nombre;
  }
  const vigente = matricula.estado === "vigente";

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <div className="no-imprimir">
        <EncabezadoPagina
          titulo="Documento de matrícula"
          descripcion="Comprobante oficial emitido con acuse del registro nacional."
          estado={
            <Insignia tono={vigente ? "exito" : "neutro"}>
              {vigente ? "Vigente" : "Anulada"}
            </Insignia>
          }
          migas={
            tramite
              ? [{ etiqueta: "Trámite", href: `/tramite/${tramite.id}` }, { etiqueta: matricula.numero }]
              : [{ etiqueta: matricula.numero }]
          }
        />
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <article className="overflow-hidden rounded-xl border border-borde bg-white">
          <header className="bg-celeste px-6 py-5 text-white">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold tracking-[0.06em] uppercase">
                  Agencia Nacional de Tránsito · Documento Vehicular
                </p>
                <p className="mt-2 font-heading text-2xl leading-tight sm:text-[28px]">
                  {matricula.numero}
                </p>
                <p className="mt-1 text-sm text-white/90">
                  Período fiscal {matricula.anio} · {municipio}
                </p>
              </div>
              <span className="rounded-md bg-white px-3.5 py-2 font-mono text-lg font-semibold tracking-wider text-texto">
                {matricula.placa}
              </span>
            </div>
          </header>

          <div className="p-6">
            <dl className="divide-y divide-borde">
              <Dato etiqueta="Número" icono={<Hash aria-hidden />} valor={matricula.numero} mono />
              <Dato etiqueta="Placa" icono={<CarFront aria-hidden />} valor={matricula.placa} mono />
              {vehiculo && (
                <>
                  <Dato etiqueta="VIN / Chasis" icono={<FileCheck2 aria-hidden />} valor={vehiculo.vin} mono />
                  <Dato etiqueta="Año modelo" icono={<CalendarDays aria-hidden />} valor={String(vehiculo.anio)} mono />
                  <Dato etiqueta="Titular" icono={<UserCheck aria-hidden />} valor={vehiculo.propietarioId} mono />
                  <Dato
                    etiqueta="Exento RTV"
                    icono={<ShieldCheck aria-hidden />}
                    valor={vehiculo.exento ? "Sí (vehículo nuevo)" : "No"}
                  />
                </>
              )}
              <Dato etiqueta="GAD / Sede" icono={<MapPin aria-hidden />} valor={municipio} />
              <Dato
                etiqueta="Emitida"
                icono={<BadgeCheck aria-hidden />}
                valor={formatoFecha(matricula.emitidaEn, true)}
              />
              <Dato etiqueta="Vigente hasta" icono={<CalendarDays aria-hidden />} valor={matricula.vigenteHasta} mono />
              <Dato etiqueta="Trámite" icono={<Hash aria-hidden />} valor={matricula.tramiteId} mono />
            </dl>
          </div>

          <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-borde bg-superficie px-6 py-3 text-[13px] text-texto-suave">
            <span>Estado registral: {vigente ? "Vigente con acuse" : "Anulada"}</span>
            <span className="font-mono text-xs">{matricula.id}</span>
          </footer>
        </article>

        <aside className="no-imprimir flex flex-col gap-4">
          <Tarjeta titulo="Acciones">
            <div className="flex flex-col gap-2">
              <Boton type="button" onClick={() => window.print()}>
                <Printer aria-hidden />
                Imprimir matrícula
              </Boton>
              {tramite && (
                <BotonEnlace href={`/tramite/${tramite.id}`} variante="contorno">
                  Volver al trámite
                </BotonEnlace>
              )}
            </div>
          </Tarjeta>
          <Aviso titulo="Validez registral">
            Este documento se habilita exclusivamente tras recibir el acuse de inscripción en el registro nacional.
          </Aviso>
        </aside>
      </div>
    </main>
  );
}
