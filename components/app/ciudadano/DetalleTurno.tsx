"use client";

import { useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { CalendarClock, CalendarDays, CalendarX2, Clock, MapPin, Printer } from "lucide-react";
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
  const [dialogo, setDialogo] = useState<"reprogramar" | "cancelar" | null>(null);
  const [cancelando, setCancelando] = useState(false);
  const [error, setError] = useState<ErrorApi | null>(null);

  if (carga.error) return <AvisoError error={carga.error} reintentar={carga.recargar} />;
  if (!carga.datos) return <Cargando texto="Cargando tu turno…" />;
  const { turno, tramite, sedes } = carga.datos;
  const sede = SEDES.find((s) => s.id === turno.sedeId);
  const max = MUNICIPIOS[tramite.municipioId].maxReprogramaciones;
  const quedan = max - turno.reprogramaciones;
  const vigente = turno.estado === "vigente";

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
        accion={
          <Boton variante="contorno" onClick={() => window.print()} className="no-imprimir">
            <Printer aria-hidden />
            Imprimir
          </Boton>
        }
      />
      <div className="grid gap-5 lg:grid-cols-[300px_minmax(0,1fr)]">
        <TarjetaQR valor={turno.qr} leyenda="Muéstralo al llegar. Sirve una sola vez y solo para este turno." />
        <div className="flex flex-col gap-5">
          <Tarjeta titulo="Detalle">
            <dl>
              <Dato etiqueta="Sede" icono={<MapPin aria-hidden />} valor={sede?.nombre ?? turno.sedeId} />
              <Dato etiqueta="Día" icono={<CalendarDays aria-hidden />} valor={<span className="first-letter:uppercase">{formatoDia(turno.fecha)}</span>} />
              <Dato etiqueta="Hora" icono={<Clock aria-hidden />} valor={turno.hora} mono />
              <Dato etiqueta="Reprogramar" icono={<CalendarClock aria-hidden />} valor={`${turno.reprogramaciones} de ${max} gratuitas`} />
            </dl>
          </Tarjeta>
          {vigente && (
            <div className="no-imprimir flex flex-wrap gap-3">
              <Boton variante="secundario" onClick={() => setDialogo("reprogramar")} disabled={quedan <= 0}>
                <CalendarClock aria-hidden />
                Reprogramar {quedan > 0 ? `(te quedan ${quedan})` : "(sin reprogramaciones)"}
              </Boton>
              <Boton variante="peligro" onClick={() => setDialogo("cancelar")}>
                <CalendarX2 aria-hidden />
                Cancelar turno
              </Boton>
            </div>
          )}
          <Aviso tono="neutro" titulo="Qué llevar">
            Tu cédula y el vehículo. No necesitas imprimir el pago: el sistema ya lo verificó.
          </Aviso>
        </div>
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
