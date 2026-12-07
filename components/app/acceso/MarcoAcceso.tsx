import { CalendarCheck2, Fingerprint, Landmark, ReceiptText, ScrollText, Split } from "lucide-react";
import { Marca } from "@/components/app/Marca";
import { PalabrasRotativas } from "./PalabrasRotativas";

const CONTENIDO = {
  ciudadano: {
    lineas: ["Tu matrícula,", "sin"],
    palabras: ["filas", "tramitadores", "sorpresas"],
    valores: [
      { icono: Landmark, titulo: "Una sola puerta", texto: "Ves en una pantalla lo que debes al SRI, la ANT, tu municipio y la prefectura." },
      { icono: ReceiptText, titulo: "Pagas antes del turno", texto: "Una sola orden de pago. El turno se reserva solo con el pago verificado." },
      { icono: CalendarCheck2, titulo: "Turnos sin intermediarios", texto: "Cupos exactos por sede y un QR de un solo uso: nadie puede revender tu turno." },
    ],
  },
  personal: {
    lineas: ["Atención", "siempre"],
    palabras: ["trazable", "verificada", "auditada"],
    valores: [
      { icono: Fingerprint, titulo: "Ingreso con dos factores", texto: "Contraseña y código de un solo uso para todo el personal." },
      { icono: Split, titulo: "Funciones separadas", texto: "Quien registra la RTV no cierra la matrícula; las excepciones piden dos supervisores." },
      { icono: ScrollText, titulo: "Todo queda en bitácora", texto: "Cada acción se registra con integridad encadenada y se concilia cada día." },
    ],
  },
} as const;

// Tarjeta blanca: figuras translúcidas, sobre todo azul, luego verde y un toque mínimo de amarillo.
const FIGURAS = (
  <div aria-hidden className="pointer-events-none absolute inset-0">
    <svg viewBox="0 0 500 700" preserveAspectRatio="none" className="absolute -bottom-20 -left-12 h-[140%] w-[140%]">
      <path d="M-40 750C60 620 40 450 140 330C230 220 380 200 420 50C440-30 430-80 430-80L-80-80-80 750Z" className="fill-tinte-celeste opacity-25" />
      <path d="M-60 770C-10 670 10 570 70 470C150 340 250 300 270 170C285 70 240-30 240-30L-80-30-80 770Z" className="fill-tinte-celeste-fuerte opacity-20" />
      <path d="M-60 780C-30 710-10 630 30 550C90 430 170 380 180 260C190 150 150 20 150 20L-80 20-80 780Z" className="fill-tinte-verde opacity-25" />
    </svg>
    <div className="absolute -top-24 -right-24 size-72 rounded-full bg-tinte-celeste opacity-25 blur-3xl" />
    <div className="absolute right-6 -bottom-16 size-40 rounded-full bg-tinte-amarillo opacity-20 blur-3xl" />
  </div>
);

/**
 * Pantallas de acceso (layout de acceso del hackathon): tarjeta con los valores a la izquierda en
 * escritorio y el formulario a la derecha. En móvil solo se ve el formulario, con la marca arriba.
 */
export function MarcoAcceso({ variante, children }: { variante: keyof typeof CONTENIDO; children: React.ReactNode }) {
  const c = CONTENIDO[variante];
  return (
    <div className="grid min-h-dvh bg-background lg:grid-cols-2">
      <div className="hidden p-4 lg:block">
        <aside className="sticky top-4 flex h-[calc(100dvh-2rem)] flex-col overflow-hidden rounded-3xl border bg-white p-10 text-foreground xl:p-14">
          {FIGURAS}
          <Marca className="relative z-10" />
          <div className="relative z-10 my-auto flex flex-col gap-12 py-10">
            <p className="max-w-[10em] text-[40px] leading-[1.12] font-bold tracking-tight xl:text-[52px] 2xl:text-6xl">
              {c.lineas[0]}
              <br />
              {c.lineas[1]}
              <br />
              <PalabrasRotativas palabras={[...c.palabras]} className="text-azul-oscuro" />
              <span className="text-azul-oscuro">.</span>
            </p>
            <ul className="max-w-md space-y-5">
              {c.valores.map(({ icono: Icono, titulo, texto }) => (
                <li key={titulo} className="flex gap-3.5">
                  <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-control border border-azul/15 bg-azul-claro text-azul-oscuro shadow-xs">
                    <Icono aria-hidden className="size-[18px]" />
                  </span>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    <span className="block text-[15px] font-semibold text-foreground">{titulo}</span>
                    {texto}
                  </p>
                </li>
              ))}
            </ul>
          </div>
          <p className="relative z-10 border-t border-foreground/10 pt-6 text-xs font-medium text-foreground/70">
            Prototipo de hackathon para la ANT · Solo datos ficticios
          </p>
        </aside>
      </div>

      <main className="flex min-h-dvh flex-col px-6 py-8 sm:px-10 lg:px-14 lg:py-12">
        <Marca className="lg:hidden" />
        <div className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-[440px]">{children}</div>
        </div>
      </main>
    </div>
  );
}
