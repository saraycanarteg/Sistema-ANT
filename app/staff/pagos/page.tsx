"use client";

import { useCallback, useEffect, useState } from "react";
import { pedir } from "@/lib/api/cliente";
import type { Fuente, Recibo } from "@/lib/contracts";

type Config = { fuente: Fuente; caida: boolean; latenciaMs: number };
type Recaudacion = { fecha: string; totalUsd: number; cantidad: number; recibos: Recibo[]; fuentes: Config[] };
const moneda = (valor: number) => new Intl.NumberFormat("es-EC", { style: "currency", currency: "USD" }).format(valor);

export default function PagosPage() {
  const [datos, setDatos] = useState<Recaudacion | null>(null);
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState<Fuente | null>(null);
  const [latencias, setLatencias] = useState<Partial<Record<Fuente, string>>>({});



  const cargar = useCallback(async () => {
    try {
      const respuesta = await pedir<Recaudacion>(
        "GET",
        "/api/pagos/dia"
      );

      setDatos(respuesta);
      setError("");
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "No se pudo cargar la recaudación"
      );
    }
  }, []);

  useEffect(() => {
    let activo = true;

    pedir<Recaudacion>("GET", "/api/pagos/dia")
      .then((respuesta: Recaudacion) => {
        if (activo) {
          setDatos(respuesta);
          setError("");
        }
      })
      .catch((e: unknown) => {
        if (activo) {
          setError(
            e instanceof Error
              ? e.message
              : "No se pudo cargar la recaudación"
          );
        }
      });

    return () => {
      activo = false;
    };
  }, []);

  async function configurar(f: Config, caida: boolean) {
    setOcupado(f.fuente);
    setError("");

    try {
      const latenciaMs = Number(
        latencias[f.fuente] ?? f.latenciaMs
      );

      await pedir("POST", "/api/pagos/fuentes", {
        fuente: f.fuente,
        caida,
        latenciaMs,
      });

      await cargar();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "No se pudo configurar la fuente"
      );
    } finally {
      setOcupado(null);
    }
  }

  return (
    <section className="mx-auto max-w-6xl space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div><p className="text-sm font-medium text-muted-foreground">Personal ANT / Recaudación</p><h1 className="text-2xl font-semibold">Prevalidación y pagos</h1><p className="text-sm text-muted-foreground">Control de recaudación y contingencia de las fuentes simuladas.</p></div>
        <button type="button" onClick={() => void cargar()} className="rounded-md border px-4 py-2 text-sm">Actualizar</button>
      </header>
      {error && <p role="alert" className="rounded-md border border-red-500 bg-red-500/10 p-3 text-sm">{error}</p>}
      {!datos ? <p role="status" className="text-sm text-muted-foreground">{error ? "No hay datos disponibles." : "Cargando datos…"}</p> : <>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="rounded-lg border bg-card p-5"><p className="text-sm text-muted-foreground">Recaudación diaria</p><p className="mt-2 text-2xl font-bold">{moneda(datos.totalUsd)}</p></div>
          <div className="rounded-lg border bg-card p-5"><p className="text-sm text-muted-foreground">Recibos emitidos</p><p className="mt-2 text-2xl font-bold">{datos.cantidad}</p></div>
          <div className="rounded-lg border bg-card p-5"><p className="text-sm text-muted-foreground">Fecha del sistema</p><p className="mt-2 text-xl font-bold">{datos.fecha}</p></div>
        </div>
        <div className="rounded-lg border p-4 space-y-4">
          <h2 className="font-semibold">Fuentes externas</h2>
          <p className="text-sm text-muted-foreground">Solo el supervisor puede cambiar el estado. Una demora de 2.000 ms o más simula un tiempo de espera agotado.</p>
          {datos.fuentes.some(f => f.caida || f.latenciaMs >= 2000) && <p role="status" className="rounded bg-amber-500/15 p-3 text-sm">Hay fuentes sin respuesta. Los trámites afectados quedan pendientes de prevalidación.</p>}
          {datos.fuentes.map(f => <div key={f.fuente} className="flex flex-wrap items-center justify-between gap-3 border-t pt-3">
            <div><p className="font-medium">{f.fuente}</p><p className={`text-sm ${f.caida || f.latenciaMs >= 2000 ? "text-red-600 dark:text-red-400" : "text-emerald-700 dark:text-emerald-400"}`}>{f.caida ? "Caída" : f.latenciaMs >= 2000 ? "Tiempo agotado" : "Operativa"}</p></div>
            <div className="flex flex-wrap items-end gap-2">
              <label className="text-xs">Latencia (ms)<input type="number" min={0} max={30000} value={latencias[f.fuente] ?? f.latenciaMs} onChange={e => setLatencias(prev => ({ ...prev, [f.fuente]: e.target.value }))} className="block w-28 rounded border bg-background p-2 text-sm" /></label>
              <button type="button" disabled={ocupado !== null} onClick={() => void configurar(f, f.caida)} className="rounded border px-3 py-2 text-sm disabled:opacity-50">Guardar latencia</button>
              <button type="button" disabled={ocupado !== null} onClick={() => void configurar(f, !f.caida)} className="rounded bg-primary px-3 py-2 text-sm text-primary-foreground disabled:opacity-50">{f.caida ? "Restablecer" : "Simular caída"}</button>
            </div>
          </div>)}
        </div>
        <div className="rounded-lg border p-4"><h2 className="mb-3 font-semibold">Recibos del día</h2>
          {datos.recibos.length === 0 ? <p className="text-sm text-muted-foreground">Todavía no se registran pagos.</p> : <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-muted"><tr><th className="p-2">Recibo</th><th className="p-2">Trámite</th><th className="p-2">Hora</th><th className="p-2 text-right">Total</th></tr></thead><tbody>{datos.recibos.map(r => <tr className="border-b" key={r.id}><td className="p-2 font-mono text-xs">{r.id}</td><td className="p-2">{r.tramiteId}</td><td className="p-2">{new Date(r.pagadoEn).toLocaleTimeString("es-EC", { timeZone: "America/Guayaquil" })}</td><td className="p-2 text-right">{moneda(r.totalUsd)}</td></tr>)}</tbody></table></div>}
        </div>
      </>}
    </section>
  );
}
