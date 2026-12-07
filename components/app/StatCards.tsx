import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

// Un conteo con su ícono, etiqueta y aclaración. `tone`: recuadro del ícono con un color de la paleta.
export type Stat = { key: string; label: string; value: number | string; hint: string; icon: LucideIcon; tone?: string };

/** Recuadros de ícono con los colores de la paleta (fondo claro + ícono en el tono). */
export const TONO_ICONO = {
  celeste: "bg-celeste-claro text-celeste",
  amarillo: "bg-amarillo-claro text-cafe",
  rojo: "bg-rojo-claro text-rojo",
  verde: "bg-verde-claro text-verde",
} as const;

// Fila de conteos compactos: dos columnas en el teléfono y cuatro desde lg. Entran escalonados.
export function StatCards({ stats }: { stats: Stat[] }) {
  return (
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {stats.map((s, i) => (
        <div
          key={s.key}
          style={{ animationDelay: `${i * 60}ms` }}
          className="panel flex animate-in items-start gap-3 px-4 py-4 duration-500 fill-mode-both fade-in slide-in-from-bottom-2"
        >
          <span aria-hidden className={cn("flex size-9 shrink-0 items-center justify-center rounded-md", s.tone ?? TONO_ICONO.celeste)}>
            <s.icon className="size-[18px]" />
          </span>
          <div className="min-w-0">
            <dt className="text-[13px] text-texto-suave">{s.label}</dt>
            <dd className="mt-0.5 font-heading text-2xl leading-tight tabular-nums">{s.value}</dd>
            <dd className="mt-0.5 text-xs leading-snug text-texto-suave">{s.hint}</dd>
          </div>
        </div>
      ))}
    </dl>
  );
}
