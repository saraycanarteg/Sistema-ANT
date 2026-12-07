import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

// Un conteo con su ícono, etiqueta y aclaración. `tone`: el recuadro del ícono (TONES); `text`: el color de la etiqueta.
export type Stat = { key: string; label: string; value: number | string; hint: string; icon: LucideIcon; tone: string; text?: string };

// Fila de conteos compactos (Alertas, Técnicos y equipos): dos columnas en el teléfono y cuatro desde lg.
export function StatCards({ stats }: { stats: Stat[] }) {
  return (
    <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {stats.map((s) => (
        <div key={s.key} className="flex items-start gap-3 panel px-4 py-3">
          <span aria-hidden className={cn("hidden size-8 shrink-0 items-center justify-center rounded-sm sm:flex", s.tone)}>
            <s.icon className="size-4" />
          </span>
          <div className="min-w-0">
            <dt className={cn("text-[11px] font-semibold tracking-wider uppercase", s.text ?? "text-muted-foreground")}>{s.label}</dt>
            <dd className="mt-0.5 font-heading text-xl leading-tight tabular-nums">{s.value}</dd>
            <dd className="mt-0.5 text-[11px] leading-snug text-muted-foreground">{s.hint}</dd>
          </div>
        </div>
      ))}
    </dl>
  );
}
