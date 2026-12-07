"use client";

import { useEffect } from "react";
import { Building2, CalendarCheck2, Network, Timer } from "lucide-react";
import { Insignia } from "@/components/app/Insignia";
import { AvisoError, Cargando, EncabezadoPagina, formatoFecha } from "@/components/app/Pagina";
import { StatCards, TONO_ICONO } from "@/components/app/StatCards";
import { api } from "@/lib/api";
import { useCarga } from "@/lib/api/useCarga";

const CADA_MS = 30_000;

/** Disponibilidad de hoy por sede y servicio, sin datos personales. Se actualiza sola. */
export function TableroPublico({ titulo = "Disponibilidad de hoy" }: { titulo?: string }) {
  const { datos, error, recargar } = useCarga(api.turnos.tablero);

  useEffect(() => {
    const t = setInterval(recargar, CADA_MS);
    return () => clearInterval(t);
  }, [recargar]);

  if (error) return <AvisoError error={error} reintentar={recargar} />;
  if (!datos) return <Cargando texto="Cargando disponibilidad…" />;

  const libres = datos.filas.reduce((n, f) => n + f.libresHoy, 0);
  const capacidad = datos.filas.reduce((n, f) => n + f.capacidadHoy, 0);
  const espera = Math.round(datos.filas.reduce((n, f) => n + f.esperaMin, 0) / Math.max(1, datos.filas.length));
  const caido = datos.integracion.legado === "caido";

  return (
    <div className="flex flex-col gap-6">
      <EncabezadoPagina
        titulo={titulo}
        descripcion={`Cupos por sede y servicio. Actualizado el ${formatoFecha(datos.actualizadoEn, true)}; se refresca cada 30 segundos.`}
      />
      <StatCards
        stats={[
          { key: "sedes", label: "Sedes", value: new Set(datos.filas.map((f) => f.sedeId)).size, hint: "Atendiendo hoy", icon: Building2, tone: TONO_ICONO.celeste },
          { key: "libres", label: "Cupos libres", value: libres, hint: `De ${capacidad} cupos del día`, icon: CalendarCheck2, tone: TONO_ICONO.verde },
          { key: "espera", label: "Espera promedio", value: `${espera} min`, hint: "Desde la llegada con turno", icon: Timer, tone: TONO_ICONO.amarillo },
          {
            key: "registro",
            label: "Registro nacional",
            value: caido ? "Contingencia" : "En línea",
            hint: caido ? `${datos.integracion.pendientes} cierres en cola` : "Cierres al instante",
            icon: Network,
            tone: caido ? TONO_ICONO.rojo : TONO_ICONO.celeste,
          },
        ]}
      />
      <div className="panel animate-in overflow-x-auto duration-500 fill-mode-both fade-in slide-in-from-bottom-2 [animation-delay:240ms]">
        <table className="w-full min-w-[640px] text-sm">
          <thead>
            <tr className="table-head text-left">
              <th className="px-4 py-3 font-medium">Sede</th>
              <th className="px-4 py-3 font-medium">Servicio</th>
              <th className="px-4 py-3 text-right font-medium">Cupos libres</th>
              <th className="px-4 py-3 font-medium">Próximo horario</th>
              <th className="px-4 py-3 text-right font-medium">Espera</th>
            </tr>
          </thead>
          <tbody>
            {datos.filas.map((f) => {
              const pct = f.capacidadHoy ? f.libresHoy / f.capacidadHoy : 0;
              return (
                <tr key={`${f.sedeId}-${f.servicio}`} className="border-t border-borde hover:bg-superficie">
                  <td className="px-4 py-3 font-medium">{f.sede}</td>
                  <td className="px-4 py-3">{f.servicio === "rtv" ? "Revisión técnica" : "Ventanilla"}</td>
                  <td className="px-4 py-3 text-right">
                    <Insignia tono={f.libresHoy === 0 ? "error" : pct < 0.2 ? "aviso" : "exito"}>
                      {f.libresHoy} / {f.capacidadHoy}
                    </Insignia>
                  </td>
                  <td className="px-4 py-3 font-mono text-[13px]">{f.proximoLibre ?? "Sin cupos hoy"}</td>
                  <td className="px-4 py-3 text-right tabular-nums">{f.esperaMin} min</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
