"use client";

import { useState } from "react";
import { ArrowRight, CalendarCheck2, CalendarDays, CarFront, Landmark, ReceiptText, Search, ShieldCheck } from "lucide-react";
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

const GARANTIAS = [
  { titulo: "Nadie revende tu turno", texto: "El turno se reserva solo con el pago verificado y el QR sirve una sola vez." },
  { titulo: "Si una entidad no responde, lo sabrás", texto: "Nunca asumimos que no debes: volvemos a consultar y te avisamos." },
  { titulo: "Tus datos, protegidos", texto: "Solo usamos lo necesario para el trámite (LOPDP) y puedes pedir acceso o corrección." },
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
    <PaginaPublica ancho="lleno">
      <section className="border-b border-borde bg-superficie">
        <div className="mx-auto grid w-full max-w-6xl items-center gap-10 px-4 py-12 md:px-8 lg:grid-cols-12 lg:gap-12 lg:py-20">
          <div className="flex flex-col items-start gap-6 lg:col-span-7">
            <p className="inline-flex items-center gap-2 rounded border border-borde bg-white px-2 py-1">
              <span aria-hidden className="size-1.5 rounded-full bg-rojo" />
              <span className="rotulo">Matriculación vehicular</span>
            </p>
            <h1 className="font-heading text-[32px] leading-[1.15] text-balance text-texto md:text-[44px] md:leading-[1.12]">
              Matricula tu vehículo sin filas, sin tramitadores y sin sorpresas.
            </h1>
            <p className="max-w-prose text-[17px] leading-relaxed text-pretty text-texto-suave">
              Ves todo lo que debes en una pantalla, pagas una sola orden y reservas un turno que nadie puede
              revender.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <BotonEnlace href="/ingresar">
                Iniciar trámite
                <ArrowRight aria-hidden />
              </BotonEnlace>
              <BotonEnlace href="/tablero" variante="contorno">
                <CalendarDays aria-hidden className="text-texto-suave" />
                Ver disponibilidad de hoy
              </BotonEnlace>
            </div>
          </div>

          <section aria-labelledby="titulo-mes" className="rounded-lg border border-borde bg-white p-6 lg:col-span-5">
            <h2 id="titulo-mes" className="font-heading text-xl">
              ¿Cuándo me toca matricular?
            </h2>
            <p className="mt-1 text-texto-suave">El mes depende del último dígito de la placa.</p>
            <form onSubmit={consultar} noValidate className="mt-5 flex flex-col gap-4">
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
            <div aria-live="polite" className="mt-4 empty:mt-0">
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
        </div>
      </section>

      <section aria-labelledby="titulo-pasos" className="mx-auto w-full max-w-6xl px-4 py-12 md:px-8 lg:py-16">
        <h2 id="titulo-pasos" className="font-heading text-xl">
          Cómo funciona
        </h2>
        <ol className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {PASOS.map(({ icono: Icono, titulo, texto }, i) => (
            <li key={titulo} className="flex flex-col gap-3.5 rounded-lg border border-borde p-5 transition-colors duration-100 hover:border-arena">
              <span className="flex items-center gap-3">
                <span className="flex size-9 items-center justify-center rounded-md border border-borde bg-superficie text-azul">
                  <Icono aria-hidden className="size-[18px]" />
                </span>
                <span className="rotulo">Paso {i + 1}</span>
              </span>
              <div>
                <p className="text-base font-semibold">{titulo}</p>
                <p className="mt-1 text-texto-suave">{texto}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="titulo-garantias" className="border-t border-borde">
        <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-12 md:px-8 lg:grid-cols-12 lg:py-16">
          <div className="lg:col-span-4">
            <span className="flex size-9 items-center justify-center rounded-md bg-azul-claro text-azul">
              <ShieldCheck aria-hidden className="size-[18px]" />
            </span>
            <h2 id="titulo-garantias" className="mt-4 font-heading text-xl">
              Lo que te garantizamos
            </h2>
            <p className="mt-1 text-texto-suave">Reglas del sistema, no promesas: así está construido.</p>
          </div>
          <dl className="grid gap-x-8 gap-y-6 sm:grid-cols-3 lg:col-span-8">
            {GARANTIAS.map((g) => (
              <div key={g.titulo}>
                <dt className="font-semibold">{g.titulo}</dt>
                <dd className="mt-1 text-texto-suave">{g.texto}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
    </PaginaPublica>
  );
}
