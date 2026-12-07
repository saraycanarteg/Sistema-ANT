import { cn } from "@/lib/utils";

/**
 * Logotipo del prototipo (el mismo del hackathon IESS, no el de la ANT), sin fondo: escudo en el color del texto (`currentColor`) con una estrella
 * blanca de cuatro puntas (cuatro arcos centrados en las esquinas). La estrella se pinta en blanco,
 * no se recorta, para que se vea igual sobre cualquier fondo. Misma figura que app/icon.svg.
 */
export function Logotipo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" aria-hidden className={className}>
      <path fill="currentColor" d="M0 0H100V50A50 50 0 0 1 0 50Z" />
      <path className="fill-blanco" d="M50 0A50 50 0 0 0 100 50A50 50 0 0 0 50 100A50 50 0 0 0 0 50A50 50 0 0 0 50 0Z" />
    </svg>
  );
}

/**
 * Marca del prototipo: logotipo (no el de la ANT) y su nombre.
 * - "completa": nombre y descripción (pantallas de acceso).
 * - "titulo": solo el nombre (sidebar).
 * - "icono": solo el logotipo (sidebar plegada).
 */
export function Marca({
  className,
  detalle = "completa",
}: {
  className?: string;
  detalle?: "completa" | "titulo" | "icono";
}) {
  return (
    <span className={cn("inline-flex items-center gap-3", className)}>
      <Logotipo className="size-9 shrink-0 text-azul-oscuro" />
      <span className={detalle === "icono" ? "sr-only" : "flex min-w-0 flex-col leading-tight"}>
        <span className="text-[15px] font-semibold tracking-tight text-texto">Matrícula y turnos</span>
        {detalle === "completa" && <span className="text-xs text-muted-foreground">Prototipo para la ANT · datos ficticios</span>}
      </span>
    </span>
  );
}
