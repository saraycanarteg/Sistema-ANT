import Link from "next/link";

type Variante = "primario" | "secundario" | "contorno" | "exito" | "peligro" | "fantasma";

const ESTILOS: Record<Variante, string> = {
  primario: "bg-azul text-white hover:bg-azul-oscuro",
  secundario: "bg-azul-claro text-azul-oscuro hover:bg-azul/15",
  contorno: "bg-white text-texto border border-borde hover:bg-superficie",
  exito: "bg-verde text-white hover:brightness-95",
  peligro: "bg-white text-rojo border border-rojo/60 hover:bg-rojo-claro",
  fantasma: "bg-transparent text-azul-oscuro hover:bg-azul-claro",
};

// 40 px de alto: supera el mínimo de 24 px de WCAG 2.5.8 sin agrandar la interfaz.
const BASE =
  "inline-flex min-h-10 items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0";

interface BotonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: Variante;
  cargando?: boolean;
}

export function Boton({ variante = "primario", cargando, disabled, children, className = "", ...resto }: BotonProps) {
  return (
    <button
      {...resto}
      disabled={disabled || cargando}
      aria-busy={cargando || undefined}
      className={`${BASE} ${ESTILOS[variante]} ${className}`}
    >
      {cargando && (
        <span aria-hidden className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
      )}
      {children}
    </button>
  );
}

export function BotonEnlace({
  href,
  variante = "primario",
  children,
  className = "",
  ...resto
}: { href: string; variante?: Variante; children: React.ReactNode; className?: string } & Omit<
  React.AnchorHTMLAttributes<HTMLAnchorElement>,
  "href"
>) {
  return (
    <Link href={href} className={`${BASE} ${ESTILOS[variante]} ${className}`} {...resto}>
      {children}
    </Link>
  );
}
