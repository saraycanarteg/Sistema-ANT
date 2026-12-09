"use client";

import { useCallback, useEffect, useState } from "react";
import { Scale } from "lucide-react";
import { Aviso } from "@/components/app/Aviso";
import { Boton } from "@/components/app/Boton";
import { Campo, Casilla } from "@/components/app/Campo";
import { Insignia } from "@/components/app/Insignia";
import { AvisoError, Cargando, Tarjeta } from "@/components/app/Pagina";
import { aErrorApi, type ErrorApi } from "@/lib/api";
import { pedir } from "@/lib/api/cliente";
import type { Conciliacion as Resultado, TipoDiferencia } from "./tipos";

const DEMO = Boolean(process.env.NEXT_PUBLIC_DEMO_FECHA);

const TIPO: Record<TipoDiferencia, string> = {
  atencion_sin_turno_valido: "Atención sin turno válido",
  mas_atendidos_que_turnos: "Más atendidos que turnos",
  turno_sin_pago: "Turno sin pago",
  matricula_sin_rtv_aprobada: "Matrícula sin RTV aprobada",
  matricula_sin_pago: "Matrícula sin pago",
  pagado_sin_turno: "Pagado sin turno",
};

// Cruce diario de turnos, RTV, pagos y registro por sede (el patrón del Caso Jaque).
export function Conciliacion({ fechaInicial }: { fechaInicial: string }) {
  const [fecha, setFecha] = useState(fechaInicial);
  const [simulado, setSimulado] = useState(false);
  const [c, setC] = useState<Resultado | null>(null);
  const [error, setError] = useState<ErrorApi | null>(null);
  const [cargando, setCargando] = useState(true);

  const cargar = useCallback(async (f: string, sim: boolean) => {
    setCargando(true);
    setError(null);
    try {
      setC(await pedir<Resultado>("GET", `/api/auditoria/conciliacion?fecha=${f}${sim ? "&simulado=1" : ""}`));
    } catch (e) {
      setError(aErrorApi(e));
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    let activo = true;
    pedir<Resultado>("GET", `/api/auditoria/conciliacion?fecha=${fechaInicial}`)
      .then((r) => activo && setC(r))
      .catch((e) => activo && setError(aErrorApi(e)))
      .finally(() => activo && setCargando(false));
    return () => {
      activo = false;
    };
  }, [fechaInicial]);

  return (
    <Tarjeta titulo="Conciliación diaria" icono={<Scale />}>
      <form
        className="flex flex-col gap-3 sm:flex-row sm:items-end"
        onSubmit={(e) => {
          e.preventDefault();
          void cargar(fecha, simulado);
        }}
      >
        <div className="sm:w-48">
          <Campo etiqueta="Fecha" type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />
        </div>
        {DEMO && <Casilla etiqueta="Datos simulados" checked={simulado} onChange={(e) => setSimulado(e.target.checked)} />}
        <Boton type="submit" cargando={cargando}>
          Conciliar
        </Boton>
      </form>

      <div className="mt-5 flex flex-col gap-4">
        {error && <AvisoError error={error} reintentar={() => void cargar(fecha, simulado)} />}
        {cargando && !c && <Cargando texto="Cruzando turnos, RTV, pagos y registro…" />}
        {c && (
          <>
            {c.cuadra ? (
              <Aviso tono="exito" titulo="El día cuadra">
                No hay diferencias críticas entre turnos, atenciones, pagos y matrículas{c.origen === "simulado" ? " (datos simulados)" : ""}.
              </Aviso>
            ) : (
              <Aviso tono="error" titulo={`${c.diferencias.filter((d) => d.severidad === "critica").length} diferencias críticas`}>
                Revisa cada caso antes de cerrar el día{c.origen === "simulado" ? " (datos simulados)" : ""}.
              </Aviso>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-texto-suave">
                  <tr>
                    <th className="py-2 pr-4 font-semibold">Sede</th>
                    <th className="py-2 pr-4 font-semibold">Turnos válidos</th>
                    <th className="py-2 pr-4 font-semibold">Atendidos</th>
                    <th className="py-2 font-semibold">Diferencia</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-borde">
                  {c.porSede.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-3 text-texto-suave">Sin turnos ni atenciones este día.</td>
                    </tr>
                  )}
                  {c.porSede.map((s) => (
                    <tr key={s.sedeId}>
                      <td className="py-2 pr-4">{s.sedeId}</td>
                      <td className="py-2 pr-4 tabular-nums">{s.turnos}</td>
                      <td className="py-2 pr-4 tabular-nums">{s.atendidos}</td>
                      <td className="py-2 tabular-nums">
                        {s.atendidos > s.turnos ? <Insignia tono="error">+{s.atendidos - s.turnos} de más</Insignia> : <Insignia tono="exito">Cuadra</Insignia>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {c.diferencias.length > 0 && (
              <ul className="divide-y divide-borde">
                {c.diferencias.map((d, i) => (
                  <li key={`${d.tipo}-${d.tramiteId ?? d.sedeId}-${i}`} className="py-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Insignia tono={d.severidad === "critica" ? "error" : "aviso"}>{d.severidad === "critica" ? "Crítica" : "Aviso"}</Insignia>
                      <span className="font-semibold">{TIPO[d.tipo]}</span>
                    </div>
                    <p className="text-sm text-texto-suave">
                      {d.detalle}
                      {d.tramiteId && <> · trámite <span className="font-mono">{d.tramiteId}</span></>}
                      {d.sedeId && <> · sede {d.sedeId}</>}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </Tarjeta>
  );
}
