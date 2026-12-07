import { CircleCheck, CircleDashed, CircleDollarSign, OctagonX } from "lucide-react";
import type { ItemPrevalidacion } from "@/lib/contracts";
import { CONCEPTO, usd, type TonoEstado } from "./estados";
import { Insignia } from "./Insignia";

/** Cómo se ve cada ítem: el estado nunca se indica solo con color (ícono y texto). */
function apariencia(item: ItemPrevalidacion): { tono: TonoEstado; texto: string; icono: React.ReactNode } {
  if (item.estado === "sin_respuesta") return { tono: "aviso", texto: "Sin respuesta", icono: <CircleDashed /> };
  if (item.concepto === "bloqueo" && item.estado === "pendiente") return { tono: "error", texto: "Bloqueo", icono: <OctagonX /> };
  if (item.estado === "pendiente") return { tono: "info", texto: "A pagar", icono: <CircleDollarSign /> };
  return { tono: "exito", texto: "Al día", icono: <CircleCheck /> };
}

/** Fila de la prevalidación: concepto, entidad que responde, estado, valor y siguiente paso. */
export function ItemFuente({ item }: { item: ItemPrevalidacion }) {
  const a = apariencia(item);
  const destacado = a.tono === "error" ? "border-rojo/40 bg-rojo-claro/60" : a.tono === "aviso" ? "border-amarillo bg-amarillo-claro/60" : "border-borde bg-white";
  return (
    <li className={`flex flex-col gap-2 rounded-lg border px-4 py-3 sm:flex-row sm:items-start sm:justify-between ${destacado}`}>
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-2 font-medium text-texto">
          {CONCEPTO[item.concepto]}
          <span className="font-mono text-[11px] tracking-wide text-texto-suave uppercase">{item.entidad}</span>
        </p>
        <p className="text-sm text-texto-suave">{item.detalle}</p>
        {item.siguientePaso && (
          <p className="mt-1 text-sm font-medium text-texto">
            <span className="text-texto-suave">Qué hacer: </span>
            {item.siguientePaso}
          </p>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-3 sm:flex-col sm:items-end sm:gap-1">
        <Insignia tono={a.tono} icono={a.icono}>
          {a.texto}
        </Insignia>
        {item.estado === "pendiente" && item.valorUsd > 0 && (
          <span className="font-heading text-base tabular-nums">{usd(item.valorUsd)}</span>
        )}
      </div>
    </li>
  );
}
