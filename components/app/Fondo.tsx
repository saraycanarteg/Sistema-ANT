import { cn } from "@/lib/utils";

// Fondos decorativos muy leves (como el panel de acceso de Control 360): tintes de la paleta sobre
// blanco, para que el blanco siga dominando. Siempre aria-hidden y sin capturar clics; el padre
// debe ser `relative` y el contenido ir encima con `relative`.

/** Ondas que suben desde una esquina inferior, con dos halos que flotan despacio. */
export function FondoOndas({ lado = "izquierda", className }: { lado?: "izquierda" | "derecha"; className?: string }) {
  return (
    <div aria-hidden className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)}>
      <svg
        viewBox="0 0 500 700"
        preserveAspectRatio="none"
        className={cn("absolute -bottom-24 h-[140%] w-[120%] max-w-[900px]", lado === "izquierda" ? "-left-16" : "-right-16 -scale-x-100")}
      >
        <path d="M-40 750C60 620 40 450 140 330C230 220 380 200 420 50C440-30 430-80 430-80L-80-80-80 750Z" className="fill-celeste-claro opacity-60" />
        <path d="M-60 760C30 650 30 520 110 400C200 270 330 240 350 100C360 30 330-50 330-50L-80-50-80 760Z" className="fill-celeste opacity-[0.03]" />
        <path d="M-60 770C-10 670 10 570 70 470C150 340 250 300 270 170C285 70 240-30 240-30L-80-30-80 770Z" className="fill-celeste opacity-[0.04]" />
        <path d="M-60 780C-30 710-10 630 30 550C90 430 170 380 180 260C190 150 150 20 150 20L-80 20-80 780Z" className="fill-celeste opacity-[0.05]" />
      </svg>
      <div className={cn("absolute -top-24 size-80 animate-flotar rounded-full bg-celeste/[0.07] blur-3xl", lado === "izquierda" ? "-right-20" : "-left-20")} />
      <div className="absolute -bottom-28 left-1/3 size-72 animate-flotar rounded-full bg-amarillo/[0.12] blur-3xl [animation-delay:-4s]" />
    </div>
  );
}

/** Retícula de puntos finos que se desvanece hacia abajo: el fondo más sobrio (panel de acceso). */
export function FondoPuntos({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn("pointer-events-none absolute inset-0 opacity-50", className)}
      style={{
        backgroundImage: "radial-gradient(var(--borde-fuerte) 0.8px, transparent 1px)",
        backgroundSize: "20px 20px",
        maskImage: "linear-gradient(to bottom, black 0%, transparent 65%)",
      }}
    />
  );
}

/** Líneas onduladas finas en la parte superior (encabezado de las páginas con menú). */
export function FondoLineas({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cn("pointer-events-none absolute inset-x-0 top-0 h-72 overflow-hidden", className)}>
      <svg viewBox="0 0 800 280" preserveAspectRatio="none" fill="none" className="absolute top-0 right-0 h-full w-full max-w-[880px]">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <path
            key={i}
            d={`M0 ${250 - i * 26}C180 ${170 - i * 26} 380 ${290 - i * 30} 560 ${170 - i * 24}S760 ${60 - i * 14} 800 ${70 - i * 18}`}
            className="stroke-celeste"
            strokeOpacity={0.07 + i * 0.022}
            strokeWidth="1.2"
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </svg>
      <div className="absolute -top-28 right-10 size-72 animate-flotar rounded-full bg-celeste/[0.06] blur-3xl" />
      <div className="absolute -top-20 right-1/3 size-56 animate-flotar rounded-full bg-amarillo/[0.10] blur-3xl [animation-delay:-5s]" />
    </div>
  );
}
