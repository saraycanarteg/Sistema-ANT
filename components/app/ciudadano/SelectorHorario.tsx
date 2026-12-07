"use client";

import { useState } from "react";
import { es } from "react-day-picker/locale";
import { BellPlus, CalendarCheck2 } from "lucide-react";
import { Aviso } from "@/components/app/Aviso";
import { Boton } from "@/components/app/Boton";
import { Selector } from "@/components/app/Campo";
import { AvisoError, Cargando, formatoDia, Vacio } from "@/components/app/Pagina";
import { Calendar } from "@/components/ui/calendar";
import { aErrorApi, api, type ErrorApi } from "@/lib/api";
import { useCarga } from "@/lib/api/useCarga";
import { fechaISO, hoy, type SedeDisponible, type Servicio, type Slot } from "@/lib/contracts";

const DIAS_ADELANTE = 30;

/**
 * Sede, día y hora con los cupos exactos de cada franja. Lo usan la reserva y la reprogramación.
 * Un horario lleno no se puede elegir; si el día no tiene cupos, se ofrece la lista de espera.
 */
export function SelectorHorario({
  sedes,
  servicio,
  textoAccion,
  alConfirmar,
  alListaEspera,
  compacto = false,
}: {
  sedes: SedeDisponible[];
  servicio: Servicio;
  textoAccion: string;
  alConfirmar: (slot: Slot) => Promise<void>;
  alListaEspera?: (sedeId: string, fecha: string) => Promise<void>;
  compacto?: boolean;
}) {
  const [desde] = useState(() => {
    const d = hoy();
    d.setHours(0, 0, 0, 0);
    return d;
  });
  const [sedeId, setSedeId] = useState(sedes[0]?.id ?? "");
  const [dia, setDia] = useState<Date | undefined>();
  const [elegido, setElegido] = useState<Slot | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<ErrorApi | null>(null);
  const sede = sedes.find((s) => s.id === sedeId);
  const fecha = dia ? fechaISO(dia) : null;
  const slots = useCarga(
    () => (fecha ? api.turnos.slots(sedeId, fecha, servicio) : Promise.resolve([] as Slot[])),
    `${sedeId}|${fecha}|${servicio}`,
  );

  const hasta = new Date(desde);
  hasta.setDate(hasta.getDate() + DIAS_ADELANTE);
  const cerrados = [0, 1, 2, 3, 4, 5, 6].filter((d) => !sede?.diasHabiles.includes(d === 0 ? 7 : d));
  const lista = slots.datos ?? [];
  const libres = lista.filter((s) => s.ocupados < s.capacidad);

  async function confirmar() {
    if (!elegido) return;
    setEnviando(true);
    setError(null);
    try {
      await alConfirmar(elegido);
    } catch (e) {
      setError(aErrorApi(e));
      setElegido(null);
      slots.recargar();
    } finally {
      setEnviando(false);
    }
  }

  async function esperar() {
    if (!alListaEspera || !fecha) return;
    setEnviando(true);
    setError(null);
    try {
      await alListaEspera(sedeId, fecha);
    } catch (e) {
      setError(aErrorApi(e));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <Selector
        etiqueta="Sede"
        value={sedeId}
        onChange={(e) => {
          setSedeId(e.target.value);
          setElegido(null);
        }}
      >
        {sedes.map((s) => (
          <option key={s.id} value={s.id}>
            {s.nombre}
            {s.porConvenio ? " (convenio)" : ""}
          </option>
        ))}
      </Selector>
      {sede?.porConvenio && (
        <Aviso tono="neutro" titulo="Sede compartida por convenio">Tu municipio tiene convenio con esta sede: te atienden igual.</Aviso>
      )}

      <div className={compacto ? "flex flex-col gap-4" : "grid gap-5 lg:grid-cols-[auto_minmax(0,1fr)]"}>
        <div className="w-fit rounded-lg border border-borde bg-white">
          <Calendar
            mode="single"
            locale={es}
            selected={dia}
            onSelect={(d) => {
              setDia(d);
              setElegido(null);
            }}
            defaultMonth={desde}
            startMonth={desde}
            endMonth={hasta}
            disabled={[{ before: desde }, { after: hasta }, { dayOfWeek: cerrados }]}
          />
        </div>

        <div className="min-w-0">
          {!fecha && <Vacio titulo="Elige un día">Los días sin atención aparecen desactivados.</Vacio>}
          {fecha && slots.cargando && <Cargando texto="Buscando horarios…" />}
          {fecha && slots.error && <AvisoError error={slots.error} reintentar={slots.recargar} />}
          {fecha && !slots.cargando && !slots.error && (
            <div className="flex flex-col gap-3">
              <p className="font-semibold first-letter:uppercase">{formatoDia(fecha)}</p>
              {lista.length === 0 && <Vacio titulo="La sede no atiende ese día" />}
              {lista.length > 0 && (
                <ul className="grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-2" aria-label="Horarios">
                  {lista.map((s) => {
                    const quedan = s.capacidad - s.ocupados;
                    return (
                      <li key={s.id}>
                        <button
                          type="button"
                          disabled={quedan === 0}
                          aria-pressed={elegido?.id === s.id}
                          onClick={() => setElegido(s)}
                          className="flex min-h-14 w-full flex-col items-center justify-center rounded-md border border-borde bg-white px-2 py-1.5 transition-colors duration-100 hover:border-celeste-medio hover:bg-celeste-claro disabled:cursor-not-allowed disabled:border-transparent disabled:bg-superficie disabled:text-texto-suave disabled:line-through aria-pressed:border-celeste aria-pressed:bg-celeste aria-pressed:text-white"
                        >
                          <span className="font-mono text-[13px] font-semibold">{s.hora}</span>
                          <span className="text-[11px]">{quedan === 0 ? "Lleno" : `${quedan} cupo${quedan === 1 ? "" : "s"}`}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
              {lista.length > 0 && libres.length === 0 && alListaEspera && (
                <Aviso
                  tono="aviso"
                  titulo="No quedan cupos este día"
                  accion={
                    <Boton variante="contorno" onClick={esperar} cargando={enviando}>
                      <BellPlus aria-hidden />
                      Avisarme si se libera uno
                    </Boton>
                  }
                >
                  Si alguien cancela o reprograma, el primer cupo libre es para la lista de espera.
                </Aviso>
              )}
            </div>
          )}
        </div>
      </div>

      {error && <AvisoError error={error} />}
      <div className="flex flex-wrap items-center gap-3 border-t border-borde pt-4">
        <Boton onClick={confirmar} disabled={!elegido} cargando={enviando && Boolean(elegido)}>
          <CalendarCheck2 aria-hidden />
          {textoAccion}
        </Boton>
        {elegido && (
          <span className="text-sm text-texto-suave">
            {sede?.nombre} · <span className="first-letter:uppercase">{formatoDia(elegido.fecha)}</span> · {elegido.hora}
          </span>
        )}
      </div>
    </div>
  );
}
