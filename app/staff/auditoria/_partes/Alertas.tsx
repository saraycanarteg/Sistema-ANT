"use client";

import { useState } from "react";
import { BellRing, Check } from "lucide-react";
import { Boton } from "@/components/app/Boton";
import { Insignia } from "@/components/app/Insignia";
import { formatoFecha, Tarjeta, Vacio } from "@/components/app/Pagina";
import { aErrorApi } from "@/lib/api";
import { pedir } from "@/lib/api/cliente";
import type { RespuestaAlertas } from "./tipos";

const REGLA: Record<string, string> = {
  rafaga_ip: "Ráfaga desde una IP",
  rafaga_dispositivo: "Ráfaga desde un dispositivo",
  repeticion_cedula: "Cédula repetida",
};

// El antifraude bloquea el intento; una persona revisa la alerta y la cierra.
export function Alertas({ datos, recargar }: { datos: RespuestaAlertas | null; recargar: () => Promise<void> }) {
  const [revisando, setRevisando] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function revisar(id: string) {
    setRevisando(id);
    setError(null);
    try {
      await pedir("POST", `/api/auditoria/alertas/${id}/revisar`, {});
      await recargar();
    } catch (e) {
      setError(aErrorApi(e).message);
    } finally {
      setRevisando(null);
    }
  }

  if (!datos) return null;
  return (
    <Tarjeta titulo="Alertas de antifraude" icono={<BellRing />}>
      {datos.fallosAntifraude > 0 && (
        <p className="mb-3 text-sm font-semibold text-cafe">El antifraude falló {datos.fallosAntifraude} veces y dejó pasar esos intentos (falla abierta).</p>
      )}
      {error && <p className="mb-3 text-sm font-semibold text-rojo">{error}</p>}
      {datos.alertas.length === 0 ? (
        <Vacio titulo="Sin alertas">Nadie superó los umbrales: más de 5 intentos por IP o dispositivo en 1 minuto, o más de 3 por cédula en 10 minutos.</Vacio>
      ) : (
        <ul className="divide-y divide-borde">
          {datos.alertas.map((a) => (
            <li key={a.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold">{REGLA[a.regla] ?? a.regla}</span>
                  <Insignia tono={a.revisada ? "neutro" : "aviso"}>{a.revisada ? "Revisada" : "Pendiente"}</Insignia>
                </div>
                <p className="text-sm text-texto-suave">
                  {a.detalle} · {formatoFecha(a.en, true)}
                </p>
              </div>
              {!a.revisada && (
                <Boton variante="contorno" cargando={revisando === a.id} onClick={() => void revisar(a.id)}>
                  <Check /> Marcar revisada
                </Boton>
              )}
            </li>
          ))}
        </ul>
      )}
    </Tarjeta>
  );
}
