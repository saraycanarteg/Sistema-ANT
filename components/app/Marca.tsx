import { cn } from "@/lib/utils";

/**
 * Logotipo del proyecto: frente de un vehículo en cuatro piezas (parabrisas, alas y defensa), en el
 * azul del logo (`text-logo`) o en `currentColor`. Misma figura que app/icon.svg.
 */
export function Logotipo({ className }: { className?: string }) {
  return (
    <svg viewBox="70 70 760 760" aria-hidden className={cn("text-logo", className)}>
      <g fill="currentColor" stroke="currentColor" strokeWidth="13" strokeLinejoin="round">
        <path d="M292 251H608L666 367H234Z" />
        <path d="M87 458H223L268 547H131Z" />
        <path d="M282 559H617L572 648H327Z" />
        <path d="M675 458H812L768 547H630Z" />
      </g>
    </svg>
  );
}

/**
 * Marca del prototipo: logotipo y nombre.
 * - "completa": nombre y descripción (pantallas de acceso).
 * - "titulo": solo el nombre (barras y menú lateral).
 * - "icono": solo el logotipo (menú plegado).
 */
export function Marca({
  className,
  detalle = "completa",
}: {
  className?: string;
  detalle?: "completa" | "titulo" | "icono";
}) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <Logotipo className="size-8 shrink-0" />
      <span className={detalle === "icono" ? "sr-only" : "flex min-w-0 flex-col leading-tight"}>
        <span className="font-heading text-[15px] text-texto">Matrícula y turnos</span>
        {detalle === "completa" && <span className="text-xs text-texto-suave">Prototipo para la ANT · datos ficticios</span>}
      </span>
    </span>
  );
}
