"use client";

import { useState } from "react";
import { ArrowRight, CalendarCheck2, CalendarClock, CarFront, Landmark, ReceiptText, Search } from "lucide-react";
import { Aviso } from "@/components/app/Aviso";
import { Boton, BotonEnlace } from "@/components/app/Boton";
import { Campo } from "@/components/app/Campo";
import { MESES, SITUACION, usd } from "@/components/app/estados";
import { AvisoError } from "@/components/app/Pagina";
import { aErrorApi, api, type ErrorApi } from "@/lib/api";
import { Placa, type Calendario } from "@/lib/contracts";
import { PaginaPublica } from "./PaginaPublica";

const PASOS = [
  { icono: Landmark, titulo: "Consulta en un solo lugar", texto: "SRI, ANT, municipio y prefectura, con el estado de cada entidad." },
  { icono: ReceiptText, titulo: "Paga una sola orden", texto: "Impuestos, tasas y multas juntos. Sin pagos sueltos ni sorpresas." },
  { icono: CalendarCheck2, titulo: "Reserva tu turno", texto: "Con el pago verificado, eliges sede, día y hora con cupos exactos." },
  { icono: CarFront, titulo: "RTV y matrícula", texto: "Con tu QR pasas la revisión y la ventanilla cierra la matrícula." },
];

/** Inicio público: qué resuelve el sistema y aviso según el mes que le toca a la placa. */
export function Inicio() {
  const [placa, setPlaca] = useState("");
  const [errorCampo, setErrorCampo] = useState<string | undefined>();
  const [error, setError] = useState<ErrorApi | null>(null);
  const [cal, setCal] = useState<Calendario | null>(null);
  const [consultando, setConsultando] = useState(false);

  async function consultar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setCal(null);
    if (!Placa.safeParse(placa).success) {
      setErrorCampo("Escribe la placa como ABC-1234.");
      return;
    }
    setErrorCampo(undefined);
    setConsultando(true);
    try {
      setCal(await api.pagos.calendario(placa));
    } catch (err) {
      setError(aErrorApi(err));
    } finally {
      setConsultando(false);
    }
  }

  const situacion = cal ? SITUACION[cal.situacion] : null;

  return (
    <PaginaPublica>
      <section className="grid items-center gap-8 py-6 lg:grid-cols-[minmax(0,1fr)_420px] lg:py-12">
        <div>
          <p className="mb-4 flex items-center gap-2 text-xs font-semibold tracking-wider text-azul-oscuro uppercase">
            <span aria-hidden className="size-2 rounded-full bg-amarillo" />
            Matriculación vehicular
          </p>
          <h1 className="max-w-[14em] text-4xl leading-[1.1] font-bold tracking-tight text-balance md:text-5xl">
            Matricula tu vehículo sin filas, sin tramitadores y sin sorpresas.
          </h1>
          <p className="mt-4 max-w-xl text-base text-texto-suave">
            Ves todo lo que debes en una pantalla, pagas una sola orden y reservas un turno que nadie puede
            revender.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <BotonEnlace href="/ingresar" className="h-11 px-5">
              Iniciar trámite
              <ArrowRight aria-hidden />
            </BotonEnlace>
            <BotonEnlace href="/tablero" variante="contorno" className="h-11 px-5">
              <CalendarClock aria-hidden />
              Ver disponibilidad de hoy
            </BotonEnlace>
          </div>
        </div>

        <section aria-labelledby="titulo-mes" className="rounded-2xl border border-borde bg-white p-6 shadow-sm">
          <h2 id="titulo-mes" className="text-lg font-semibold">
            ¿Cuándo me toca matricular?
          </h2>
          <p className="mt-1 text-sm text-texto-suave">El mes depende del último dígito de la placa.</p>
          <form onSubmit={consultar} noValidate className="mt-4 flex flex-col gap-3">
            <Campo
              etiqueta="Placa"
              value={placa}
              onChange={(e) => setPlaca(e.target.value.toUpperCase())}
              placeholder="PDA-1005"
              maxLength={8}
              error={errorCampo}
            />
            <Boton type="submit" variante="secundario" cargando={consultando}>
              <Search aria-hidden />
              Consultar mi mes
            </Boton>
          </form>
          <div aria-live="polite" className="mt-4">
            {error && <AvisoError error={error} />}
            {cal && situacion && (
              <Aviso tono={situacion.tono} titulo={`${situacion.etiqueta}: tu mes es ${MESES[cal.mesAsignado - 1]}`}>
                {cal.situacion === "atrasado" && cal.multaRezagoUsd > 0 && (
                  <>Se suma una multa por matriculación tardía de {usd(cal.multaRezagoUsd)} a tu orden. </>
                )}
                {cal.prorrogaHasta && <>Tienes prórroga hasta el {cal.prorrogaHasta}. </>}
                {cal.situacion === "adelantado" && "Puedes matricular antes de tu mes sin recargo. "}
                {cal.situacion === "en_mes" && "Es el mejor momento: hay más cupos al inicio del mes. "}
              </Aviso>
            )}
          </div>
        </section>
      </section>

      <section aria-labelledby="titulo-pasos" className="py-6">
        <h2 id="titulo-pasos" className="mb-4 text-xl font-semibold tracking-tight">
          Cómo funciona
        </h2>
        <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {PASOS.map(({ icono: Icono, titulo, texto }, i) => (
            <li key={titulo} className="panel flex flex-col gap-3 p-5">
              <span className="flex items-center gap-3">
                <span className="flex size-9 items-center justify-center rounded-control border border-azul/15 bg-azul-claro text-azul-oscuro">
                  <Icono aria-hidden className="size-[18px]" />
                </span>
                <span className="font-mono text-xs text-texto-suave">Paso {i + 1}</span>
              </span>
              <p className="font-semibold">{titulo}</p>
              <p className="text-sm text-texto-suave">{texto}</p>
            </li>
          ))}
        </ol>
      </section>
    </PaginaPublica>
  );
}
