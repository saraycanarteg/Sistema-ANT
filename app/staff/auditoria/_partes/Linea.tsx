"use client";

import { useState } from "react";
import { History, Search } from "lucide-react";
import { Boton } from "@/components/app/Boton";
import { Campo } from "@/components/app/Campo";
import { AvisoError, formatoFecha, Tarjeta, Vacio } from "@/components/app/Pagina";
import { aErrorApi, type ErrorApi } from "@/lib/api";
import { pedir } from "@/lib/api/cliente";
import { corto, type EventoAuditoria } from "./tipos";

// Línea de tiempo de un trámite. Sin id: los 200 eventos más recientes.
export function Linea() {
  const [tramiteId, setTramiteId] = useState("");
  const [eventos, setEventos] = useState<EventoAuditoria[] | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<ErrorApi | null>(null);

  async function buscar(e?: React.FormEvent) {
    e?.preventDefault();
    setCargando(true);
    setError(null);
    try {
      const q = tramiteId.trim() ? `?tramiteId=${encodeURIComponent(tramiteId.trim())}` : "";
      setEventos(await pedir<EventoAuditoria[]>("GET", `/api/auditoria/eventos${q}`));
    } catch (err) {
      setError(aErrorApi(err));
    } finally {
      setCargando(false);
    }
  }

  return (
    <Tarjeta titulo="Línea de tiempo" icono={<History />}>
      <form onSubmit={buscar} className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="sm:w-80">
          <Campo etiqueta="Id del trámite" placeholder="Vacío: últimos eventos" value={tramiteId} onChange={(e) => setTramiteId(e.target.value)} />
        </div>
        <Boton type="submit" cargando={cargando}>
          <Search /> Buscar
        </Boton>
      </form>
      <div className="mt-5">
        {error && <AvisoError error={error} reintentar={() => void buscar()} />}
        {eventos && eventos.length === 0 && <Vacio titulo="Sin eventos">Este trámite todavía no tiene eventos en la bitácora.</Vacio>}
        {eventos && eventos.length > 0 && (
          <ol className="relative flex flex-col gap-3 border-l border-borde pl-5">
            {eventos.map((ev) => {
              const { _sanitizado, _boveda, ...datos } = ev.datos as Record<string, unknown>;
              return (
                <li key={ev.seq} className="relative">
                  <span aria-hidden className="absolute -left-[25px] top-1.5 size-2.5 rounded-full bg-celeste" />
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <span className="font-mono text-xs text-texto-suave">#{ev.seq}</span>
                    <span className="font-semibold">{ev.tipo}</span>
                    <span className="text-sm text-texto-suave">por {ev.actor.startsWith("boveda:") ? "(dato protegido)" : ev.actor}</span>
                    <span className="text-xs text-texto-suave">{formatoFecha(ev.en, true)}</span>
                  </div>
                  {Object.keys(datos).length > 0 && (
                    <pre className="mt-1 overflow-x-auto rounded bg-superficie px-2 py-1 text-xs">{JSON.stringify(datos)}</pre>
                  )}
                  <p className="mt-1 text-xs text-texto-suave">
                    hash <span className="font-mono">{corto(ev.hash)}</span> · anterior <span className="font-mono">{corto(ev.prevHash)}</span>
                    {Array.isArray(_sanitizado) && <span className="ml-2 font-semibold text-cafe">· saneado: {_sanitizado.join(", ")}</span>}
                    {Boolean(_boveda) && <span className="ml-2">· con datos en la bóveda</span>}
                  </p>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </Tarjeta>
  );
}
