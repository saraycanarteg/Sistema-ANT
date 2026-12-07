"use client";

import { useParams, useRouter } from "next/navigation";
import { Aviso } from "@/components/app/Aviso";
import { BotonEnlace } from "@/components/app/Boton";
import { useNotificar } from "@/components/app/Notificaciones";
import { AvisoError, Cargando, EncabezadoPagina, Tarjeta } from "@/components/app/Pagina";
import { api } from "@/lib/api";
import { useCarga } from "@/lib/api/useCarga";
import { SelectorHorario } from "./SelectorHorario";

/** Reserva: solo con el pago verificado. Los exentos de RTV reservan turno de ventanilla. */
export function ReservaTurno() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const notificar = useNotificar();
  const carga = useCarga(
    () => Promise.all([api.tramites.get(id), api.turnos.sedes(id), api.pagos.prevalidar(id)]),
    id,
  );

  if (carga.error) return <AvisoError error={carga.error} reintentar={carga.recargar} />;
  if (!carga.datos) return <Cargando texto="Buscando sedes…" />;
  const [tramite, sedes, pre] = carga.datos;
  const servicio = pre.requiereRtv ? "rtv" : "ventanilla";

  return (
    <>
      <EncabezadoPagina
        titulo={servicio === "rtv" ? "Turno para la revisión técnica" : "Turno de ventanilla"}
        descripcion={
          servicio === "rtv"
            ? "Elige sede, día y hora. Llega 10 minutos antes con tu código QR."
            : "Tu vehículo está exento de RTV este año: el turno es directo para la ventanilla."
        }
        migas={[
          { etiqueta: "Mis trámites", href: "/tramites" },
          { etiqueta: tramite.placa, href: `/tramite/${id}` },
          { etiqueta: "Turno" },
        ]}
      />
      {tramite.estado === "turno_reservado" && tramite.turnoId ? (
        <Aviso titulo="Este trámite ya tiene un turno" accion={<BotonEnlace href={`/turno/${tramite.turnoId}`}>Ver mi turno</BotonEnlace>}>
          Puedes reprogramarlo o cancelarlo desde su pantalla.
        </Aviso>
      ) : tramite.estado !== "pagado" ? (
        <Aviso tono="aviso" titulo="Primero paga la orden" accion={<BotonEnlace href={`/tramite/${id}`}>Ver lo que debo</BotonEnlace>}>
          El turno se reserva solo con el pago verificado: así nadie acapara cupos.
        </Aviso>
      ) : (
        <Tarjeta acento="azul">
          <SelectorHorario
            sedes={sedes}
            servicio={servicio}
            textoAccion="Reservar este horario"
            alConfirmar={async (slot) => {
              const turno = await api.turnos.reservar(id, slot.id);
              notificar("Turno reservado. Guarda tu código QR.");
              router.push(`/turno/${turno.id}`);
            }}
            alListaEspera={async (sedeId, fecha) => {
              const r = await api.turnos.listaEspera(id, sedeId, fecha, servicio);
              notificar(`Quedaste en la lista de espera (puesto ${r.posicion}). Te avisaremos por correo.`, "info");
            }}
          />
        </Tarjeta>
      )}
    </>
  );
}
