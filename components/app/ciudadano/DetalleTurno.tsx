"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { CalendarClock, CalendarDays, CalendarX2, Check, Clock, Copy, MapPin, Printer } from "lucide-react";
import { Aviso } from "@/components/app/Aviso";
import { Boton } from "@/components/app/Boton";
import { Dialogo } from "@/components/app/Dialogo";
import type { TonoEstado } from "@/components/app/estados";
import { Insignia } from "@/components/app/Insignia";
import { useNotificar } from "@/components/app/Notificaciones";
import { AvisoError, Cargando, Dato, EncabezadoPagina, formatoDia, Tarjeta } from "@/components/app/Pagina";
import { TarjetaQR } from "@/components/app/TarjetaQR";
import { aErrorApi, api, type ErrorApi } from "@/lib/api";
import { useCarga } from "@/lib/api/useCarga";
import { MUNICIPIOS, SEDES, type Turno } from "@/lib/contracts";
import { SelectorHorario } from "./SelectorHorario";

const ESTADO_TURNO: Record<Turno["estado"], { etiqueta: string; tono: TonoEstado }> = {
  vigente: { etiqueta: "Vigente", tono: "exito" },
  cancelado: { etiqueta: "Cancelado", tono: "neutro" },
  consumido: { etiqueta: "Atendido", tono: "info" },
};

/** Turno con su QR de un solo uso; se puede reprogramar (gratis, con límite) o cancelar. */
export function DetalleTurno() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const notificar = useNotificar();
  const carga = useCarga(async () => {
    const turno = await api.turnos.get(id);
    const [tramite, sedes] = await Promise.all([api.tramites.get(turno.tramiteId), api.turnos.sedes(turno.tramiteId)]);
    return { turno, tramite, sedes };
  }, id);
  const [dialogo, setDialogo] = useState<"reprogramar" | "cancelar" | "codigo" | null>(null);
  const [cancelando, setCancelando] = useState(false);
  const [error, setError] = useState<ErrorApi | null>(null);
  const [copiado, setCopiado] = useState(false);

  // La confirmación de copia vive en el mismo botón y vuelve sola a su texto.
  useEffect(() => {
    if (!copiado) return;
    const t = setTimeout(() => setCopiado(false), 2500);
    return () => clearTimeout(t);
  }, [copiado]);

  if (carga.error) return <AvisoError error={carga.error} reintentar={carga.recargar} />;
  if (!carga.datos) return <Cargando texto="Cargando tu turno…" />;
  const { turno, tramite, sedes } = carga.datos;
  const sede = SEDES.find((s) => s.id === turno.sedeId);
  const max = MUNICIPIOS[tramite.municipioId].maxReprogramaciones;
  const quedan = max - turno.reprogramaciones;
  const vigente = turno.estado === "vigente";

  // En la sede el operador escanea el QR; sin lector, pega este mismo código. Si el navegador no
  // deja copiar (http fuera de localhost), se muestra para copiarlo a mano.
  async function copiarCodigo() {
    try {
      await navigator.clipboard.writeText(turno.qr);
      setCopiado(true);
    } catch {
      setDialogo("codigo");
    }
  }

  async function cancelar() {
    setCancelando(true);
    setError(null);
    try {
      await api.turnos.cancelar(id);
      notificar("Turno cancelado. El cupo quedó libre para otra persona.", "info");
      router.push(`/tramite/${turno.tramiteId}`);
    } catch (e) {
      setError(aErrorApi(e));
      setCancelando(false);
    }
  }

  return (
    <>
      <EncabezadoPagina
        titulo={turno.servicio === "rtv" ? "Turno de revisión técnica" : "Turno de ventanilla"}
        estado={<Insignia tono={ESTADO_TURNO[turno.estado].tono}>{ESTADO_TURNO[turno.estado].etiqueta}</Insignia>}
        descripcion={`Vehículo ${tramite.placa}`}
        migas={[
          { etiqueta: "Mis trámites", href: "/tramites" },
          { etiqueta: tramite.placa, href: `/tramite/${tramite.id}` },
          { etiqueta: "Turno" },
        ]}
      />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        {/* Boleto del turno: franja celeste con hora y placa, QR y detalle. */}
        <article className="animate-in overflow-hidden rounded-xl border border-borde bg-white shadow-[0_16px_40px_-24px_rgb(32_120_194/0.45)] duration-500 fade-in zoom-in-[0.98]">
          <header className="relative overflow-hidden bg-celeste px-6 py-5 text-white">
            <svg aria-hidden viewBox="0 0 600 120" preserveAspectRatio="none" fill="none" className="absolute inset-0 h-full w-full">
              {[0, 1, 2, 3].map((i) => (
                <path key={i} d={`M0 ${100 - i * 18}C150 ${60 - i * 18} 300 ${130 - i * 20} 600 ${40 - i * 10}`} stroke="white" strokeOpacity={0.12 + i * 0.03} />
              ))}
            </svg>
            <p className="relative text-xs font-semibold tracking-[0.06em] uppercase">
              {turno.servicio === "rtv" ? "Revisión técnica vehicular" : "Ventanilla de matrícula"} · {sede?.nombre ?? turno.sedeId}
            </p>
            <div className="relative mt-3 flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="font-heading text-[44px] leading-none tabular-nums">{turno.hora}</p>
                <p className="mt-1.5 text-[15px] first-letter:uppercase">{formatoDia(turno.fecha)}</p>
              </div>
              <span className="rounded-md bg-white px-3 py-1.5 font-mono text-lg font-semibold tracking-wider text-texto">{tramite.placa}</span>
            </div>
          </header>
          <div className="grid gap-6 p-6 md:grid-cols-[auto_minmax(0,1fr)] md:items-center">
            <TarjetaQR valor={turno.qr} />
            <dl>
              <Dato etiqueta="Sede" icono={<MapPin aria-hidden />} valor={sede?.nombre ?? turno.sedeId} />
              <Dato etiqueta="Día" icono={<CalendarDays aria-hidden />} valor={<span className="first-letter:uppercase">{formatoDia(turno.fecha)}</span>} />
              <Dato etiqueta="Hora" icono={<Clock aria-hidden />} valor={turno.hora} mono />
              <Dato etiqueta="Reprogramar" icono={<CalendarClock aria-hidden />} valor={`${turno.reprogramaciones} de ${max} gratuitas`} />
            </dl>
          </div>
          <footer className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-dashed border-borde-fuerte/40 bg-superficie px-6 py-3 text-[13px]">
            <span className="inline-flex items-center gap-1.5 rounded bg-amarillo-claro px-2 py-1 font-semibold text-cafe">
              <Clock aria-hidden className="size-3.5" />
              Llega 10 minutos antes
            </span>
            <span className="text-texto-suave">El QR sirve una sola vez y solo para este turno.</span>
          </footer>
        </article>

        <aside className="no-imprimir flex flex-col gap-4">
          <Tarjeta titulo="Gestionar turno">
            <div className="flex flex-col gap-2">
              {vigente && (
                <>
                  <Boton variante="secundario" onClick={() => setDialogo("reprogramar")} disabled={quedan <= 0}>
                    <CalendarClock aria-hidden />
                    Reprogramar {quedan > 0 ? `(te quedan ${quedan})` : "(sin cupo)"}
                  </Boton>
                  <Boton variante="peligro" onClick={() => setDialogo("cancelar")}>
                    <CalendarX2 aria-hidden />
                    Cancelar turno
                  </Boton>
                  <Boton variante="contorno" onClick={() => void copiarCodigo()}>
                    {copiado ? <Check aria-hidden /> : <Copy aria-hidden />}
                    <span aria-live="polite">{copiado ? "Código del QR copiado" : "Copiar código del QR"}</span>
                  </Boton>
                </>
              )}
              <Boton variante="contorno" onClick={() => window.print()}>
                <Printer aria-hidden />
                Imprimir
              </Boton>
            </div>
          </Tarjeta>
          <Aviso titulo="Qué llevar">Tu cédula y el vehículo. No necesitas imprimir el pago: el sistema ya lo verificó.</Aviso>
        </aside>
      </div>

      <Dialogo abierto={dialogo === "reprogramar"} titulo="Reprogramar turno" alCerrar={() => setDialogo(null)}>
        {dialogo === "reprogramar" && (
          <SelectorHorario
            compacto
            sedes={sedes}
            servicio={turno.servicio}
            textoAccion="Cambiar a este horario"
            alConfirmar={async (slot) => {
              await api.turnos.reprogramar(id, slot.id);
              setDialogo(null);
              notificar("Turno reprogramado. Tu código QR se actualizó.");
              carga.recargar();
            }}
          />
        )}
      </Dialogo>

      <Dialogo abierto={dialogo === "codigo"} titulo="Código del QR" alCerrar={() => setDialogo(null)}>
        <p>Es el mismo dato que lleva el QR. Selecciónalo y cópialo si en la sede no hay lector.</p>
        <p className="mt-3 rounded-lg border border-borde bg-superficie p-3 font-mono text-[13px] break-all select-all">{turno.qr}</p>
      </Dialogo>

      <Dialogo
        abierto={dialogo === "cancelar"}
        titulo="¿Cancelar el turno?"
        alCerrar={() => setDialogo(null)}
        pie={
          <>
            <Boton variante="contorno" onClick={() => setDialogo(null)}>
              Mantener turno
            </Boton>
            <Boton variante="peligro" onClick={cancelar} cargando={cancelando}>
              Sí, cancelar
            </Boton>
          </>
        }
      >
        <p>El cupo se libera para la lista de espera. Tu pago sigue válido y puedes reservar otro turno.</p>
        {error && (
          <div className="mt-3">
            <AvisoError error={error} />
          </div>
        )}
      </Dialogo>
    </>
  );
}
