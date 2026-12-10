"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BadgeCheck,
  CalendarCheck2,
  CalendarDays,
  CarFront,
  Landmark,
  LockKeyhole,
  ReceiptText,
  RefreshCw,
  Search,
  ShieldCheck,
} from "lucide-react";
import { Aviso } from "@/components/app/Aviso";
import { Boton, BotonEnlace } from "@/components/app/Boton";
import { Campo } from "@/components/app/Campo";
import { MESES, SITUACION, usd } from "@/components/app/estados";
import { FondoOndas } from "@/components/app/Fondo";
import { AvisoError } from "@/components/app/Pagina";
import { inicioDe, useSesion } from "@/components/app/SesionProvider";
import { TONO_ICONO } from "@/components/app/StatCards";
import { aErrorApi, api, type ErrorApi } from "@/lib/api";
import { Placa, type Calendario } from "@/lib/contracts";
import { PaginaPublica } from "./PaginaPublica";

const PASOS = [
  { icono: Landmark, tono: TONO_ICONO.celeste, titulo: "Consulta en un solo lugar", texto: "SRI, ANT, municipio y prefectura, con el estado de cada entidad." },
  { icono: ReceiptText, tono: TONO_ICONO.amarillo, titulo: "Paga una sola orden", texto: "Impuestos, tasas y multas juntos. Sin pagos sueltos ni sorpresas." },
  { icono: CalendarCheck2, tono: TONO_ICONO.rojo, titulo: "Reserva tu turno", texto: "Con el pago verificado, eliges sede, día y hora con cupos exactos." },
  { icono: CarFront, tono: TONO_ICONO.celeste, titulo: "RTV y matrícula", texto: "Con tu QR pasas la revisión y la ventanilla cierra la matrícula." },
];

const GARANTIAS = [
  { icono: LockKeyhole, tono: TONO_ICONO.rojo, titulo: "Nadie revende tu turno", texto: "El turno se reserva solo con el pago verificado y el QR sirve una sola vez." },
  { icono: RefreshCw, tono: TONO_ICONO.amarillo, titulo: "Si una entidad no responde, lo sabrás", texto: "Nunca asumimos que no debes: volvemos a consultar y te avisamos." },
  { icono: BadgeCheck, tono: TONO_ICONO.celeste, titulo: "Tus datos, protegidos", texto: "Solo usamos lo necesario para el trámite (LOPDP) y puedes pedir acceso o corrección." },
];

const CIFRAS = [
  { valor: "5", texto: "entidades en una consulta", punto: "bg-celeste" },
  { valor: "1", texto: "sola orden de pago", punto: "bg-amarillo" },
  { valor: "0", texto: "intermediarios", punto: "bg-rojo" },
];

/** Entrada escalonada: cada bloque aparece un poco después del anterior. */
const entrada = (i: number) => ({
  className: "animate-in duration-500 fill-mode-both fade-in slide-in-from-bottom-2",
  style: { animationDelay: `${i * 80}ms` },
});

/** Inicio público: qué resuelve el sistema y aviso según el mes que le toca a la placa. */
export function Inicio() {
  const { sesion } = useSesion();
  const router = useRouter();
  const [placa, setPlaca] = useState("");
  const [errorCampo, setErrorCampo] = useState<string | undefined>();
  const [error, setError] = useState<ErrorApi | null>(null);
  const [cal, setCal] = useState<Calendario | null>(null);
  const [consultando, setConsultando] = useState(false);

  // Con sesión iniciada, el inicio es su panel (con el menú lateral).
  useEffect(() => {
    if (sesion) router.replace(inicioDe(sesion));
  }, [sesion, router]);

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
      <section className="relative overflow-hidden border-b border-borde">
        <FondoOndas lado="derecha" />
        <div className="relative mx-auto grid w-full max-w-7xl items-center gap-10 px-4 py-12 md:px-8 lg:grid-cols-12 lg:gap-14 lg:py-20">
          <div className="flex flex-col items-start gap-6 lg:col-span-7">
            <p {...entrada(0)}>
              <span className="inline-flex items-center gap-2 rounded border border-borde bg-white px-2 py-1">
                <span aria-hidden className="size-1.5 rounded-full bg-rojo" />
                <span className="rotulo">Matriculación vehicular</span>
              </span>
            </p>
            <h1
              {...entrada(1)}
              className={`${entrada(1).className} font-heading text-[34px] leading-[1.12] text-balance text-texto md:text-[50px] md:leading-[1.08]`}
            >
              Matricula tu vehículo sin filas, sin tramitadores y{" "}
              <span className="relative whitespace-nowrap text-celeste">
                sin sorpresas.
                <svg aria-hidden viewBox="0 0 300 14" preserveAspectRatio="none" className="absolute -bottom-1.5 left-0 h-3 w-full">
                  <path d="M3 9C60 3 120 2 160 5S250 11 297 4" fill="none" className="stroke-amarillo" strokeWidth="5" strokeLinecap="round" />
                </svg>
              </span>
            </h1>
            <p {...entrada(2)} className={`${entrada(2).className} max-w-prose text-[17px] leading-relaxed text-pretty text-texto-suave`}>
              Ves todo lo que debes en una pantalla, pagas una sola orden y reservas un turno que nadie puede
              revender.
            </p>
            <div {...entrada(3)} className={`${entrada(3).className} flex flex-wrap gap-3 pt-1`}>
              <BotonEnlace href="/ingresar" className="group">
                Iniciar trámite
                <ArrowRight aria-hidden className="transition-transform group-hover:translate-x-0.5" />
              </BotonEnlace>
              <BotonEnlace href="/tablero" variante="contorno">
                <CalendarDays aria-hidden className="text-celeste" />
                Ver disponibilidad de hoy
              </BotonEnlace>
            </div>
            <dl {...entrada(4)} className={`${entrada(4).className} mt-4 flex flex-wrap gap-x-8 gap-y-3`}>
              {CIFRAS.map((c) => (
                <div key={c.texto} className="flex items-baseline gap-2">
                  <dt className="sr-only">{c.texto}</dt>
                  <dd className="flex items-baseline gap-2">
                    <span aria-hidden className={`size-2 self-center rounded-full ${c.punto}`} />
                    <span className="font-heading text-2xl">{c.valor}</span>
                    <span className="text-texto-suave">{c.texto}</span>
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          <section
            aria-labelledby="titulo-mes"
            {...entrada(3)}
            className={`${entrada(3).className} rounded-xl border border-borde bg-white p-6 shadow-[0_8px_30px_-12px_rgb(32_120_194/0.18)] lg:col-span-5 md:p-7`}
          >
            <span className="flex size-10 items-center justify-center rounded-md bg-amarillo-claro text-cafe">
              <CalendarDays aria-hidden className="size-5" />
            </span>
            <h2 id="titulo-mes" className="mt-4 font-heading text-xl">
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
                <div className="animate-in duration-300 fade-in slide-in-from-bottom-1">
                  <Aviso tono={situacion.tono} titulo={`${situacion.etiqueta}: tu mes es ${MESES[cal.mesAsignado - 1]}`}>
                    {cal.situacion === "atrasado" && cal.multaRezagoUsd > 0 && (
                      <>Se suma una multa por matriculación tardía de {usd(cal.multaRezagoUsd)} a tu orden. </>
                    )}
                    {cal.prorrogaHasta && <>Tienes prórroga hasta el {cal.prorrogaHasta}. </>}
                    {cal.situacion === "adelantado" && "Puedes matricular antes de tu mes sin recargo. "}
                    {cal.situacion === "en_mes" && "Es el mejor momento: hay más cupos al inicio del mes. "}
                  </Aviso>
                </div>
              )}
            </div>
          </section>
        </div>
      </section>

      <section aria-labelledby="titulo-pasos" className="mx-auto w-full max-w-7xl px-4 py-14 md:px-8 lg:py-20">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="rotulo text-celeste">Paso a paso</p>
            <h2 id="titulo-pasos" className="mt-1 font-heading text-2xl md:text-[28px]">
              Cómo funciona
            </h2>
          </div>
          <p className="max-w-md text-texto-suave">Cuatro pasos, en este orden. Siempre ves en cuál estás y quién tiene que actuar.</p>
        </div>
        <ol className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {PASOS.map(({ icono: Icono, tono, titulo, texto }, i) => (
            <li
              key={titulo}
              style={{ animationDelay: `${i * 90}ms` }}
              className="group flex animate-in flex-col gap-4 rounded-xl border border-borde bg-white p-5 transition duration-200 fill-mode-both fade-in slide-in-from-bottom-3 hover:-translate-y-0.5 hover:border-celeste-medio hover:shadow-[0_10px_30px_-15px_rgb(32_120_194/0.35)]"
            >
              <span className="flex items-center justify-between">
                <span className={`flex size-10 items-center justify-center rounded-md transition-transform group-hover:scale-105 ${tono}`}>
                  <Icono aria-hidden className="size-5" />
                </span>
                <span className="font-heading text-3xl text-celeste-medio">{String(i + 1).padStart(2, "0")}</span>
              </span>
              <div>
                <p className="text-base font-semibold">{titulo}</p>
                <p className="mt-1 text-texto-suave">{texto}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="titulo-garantias" className="relative overflow-hidden border-t border-borde">
        <FondoOndas lado="izquierda" className="opacity-70" />
        <div className="relative mx-auto grid w-full max-w-7xl gap-10 px-4 py-14 md:px-8 lg:grid-cols-12 lg:py-20">
          <div className="lg:col-span-4">
            <span className="flex size-10 items-center justify-center rounded-md bg-celeste text-white">
              <ShieldCheck aria-hidden className="size-5" />
            </span>
            <h2 id="titulo-garantias" className="mt-4 font-heading text-2xl md:text-[28px]">
              Lo que te garantizamos
            </h2>
            <p className="mt-2 text-texto-suave">Reglas del sistema, no promesas: así está construido.</p>
          </div>
          <dl className="grid gap-4 sm:grid-cols-3 lg:col-span-8">
            {GARANTIAS.map(({ icono: Icono, tono, titulo, texto }) => (
              <div key={titulo} className="rounded-xl border border-borde bg-white/90 p-5 backdrop-blur-sm">
                <span className={`flex size-9 items-center justify-center rounded-md ${tono}`}>
                  <Icono aria-hidden className="size-[18px]" />
                </span>
                <dt className="mt-4 font-semibold">{titulo}</dt>
                <dd className="mt-1 text-texto-suave">{texto}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
    </PaginaPublica>
  );
}
