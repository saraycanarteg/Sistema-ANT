import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

// Un conteo con su ícono, etiqueta y aclaración. `tone`: color del ícono (p. ej. "text-azul").
export type Stat = { key: string; label: string; value: number | string; hint: string; icon: LucideIcon; tone?: string };

// Fila de conteos compactos: dos columnas en el teléfono y cuatro desde lg.
export function StatCards({ stats }: { stats: Stat[] }) {
  return (
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {stats.map((s) => (
        <div key={s.key} className="panel px-4 py-4">
          <dt className="flex items-center gap-2 text-[13px] text-texto-suave">
            <s.icon aria-hidden className={cn("size-4 shrink-0", s.tone ?? "text-texto-suave")} />
            {s.label}
          </dt>
          <dd className="mt-2 font-heading text-2xl leading-tight tabular-nums">{s.value}</dd>
          <dd className="mt-1 text-xs leading-snug text-texto-suave">{s.hint}</dd>
        </div>
      ))}
    </dl>
  );
}
