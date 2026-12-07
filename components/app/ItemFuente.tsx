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

/**
 * Fila de la prevalidación (va dentro de una lista con divisores): concepto, entidad, estado,
 * valor y siguiente paso. Las filas que piden atención llevan un fondo suave.
 */
export function ItemFuente({ item }: { item: ItemPrevalidacion }) {
  const a = apariencia(item);
  const fondo = a.tono === "error" ? "bg-rojo-claro/60" : a.tono === "aviso" ? "bg-amarillo-claro/70" : "bg-white";
  return (
    <li className={`flex flex-col gap-2 px-4 py-3.5 sm:flex-row sm:items-start sm:justify-between ${fondo}`}>
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-x-2 font-medium text-texto">
          {CONCEPTO[item.concepto]}
          <span className="text-xs font-normal text-texto-suave">· {item.entidad}</span>
        </p>
        <p className="mt-0.5 text-[13px] text-texto-suave">{item.detalle}</p>
        {item.siguientePaso && (
          <p className="mt-1.5 text-[13px] text-texto">
            <span className="font-semibold">Qué hacer: </span>
            {item.siguientePaso}
          </p>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-3 sm:flex-col sm:items-end sm:gap-1.5">
        <Insignia tono={a.tono} icono={a.icono}>
          {a.texto}
        </Insignia>
        {item.estado === "pendiente" && item.valorUsd > 0 && (
          <span className="font-mono text-sm font-medium tabular-nums">{usd(item.valorUsd)}</span>
        )}
      </div>
    </li>
  );
}
