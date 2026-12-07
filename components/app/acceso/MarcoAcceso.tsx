import { CalendarCheck2, Fingerprint, Landmark, ReceiptText, ScrollText, Split } from "lucide-react";
import Link from "next/link";
import { Insignia } from "@/components/app/Insignia";
import { FondoPuntos } from "@/components/app/Fondo";
import { Marca } from "@/components/app/Marca";
import { TONO_ICONO } from "@/components/app/StatCards";
import { PalabrasRotativas } from "./PalabrasRotativas";

const CONTENIDO = {
  ciudadano: {
    lineas: ["Tu matrícula,", "sin"],
    palabras: ["filas", "tramitadores", "sorpresas"],
    valores: [
      { icono: Landmark, titulo: "Una sola puerta", texto: "Lo que debes al SRI, la ANT, tu municipio y la prefectura, en una pantalla." },
      { icono: ReceiptText, titulo: "Pagas antes del turno", texto: "Una sola orden. El turno se reserva solo con el pago verificado." },
      { icono: CalendarCheck2, titulo: "Turnos sin intermediarios", texto: "Cupos exactos y un QR de un solo uso: nadie puede revender tu turno." },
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

/** Vista previa del producto (datos ficticios): la orden unificada que ve el ciudadano. */
function VistaOrden() {
  const filas = [
    ["Impuesto a la propiedad", "SRI", "$120,40"],
    ["Tasa de matrícula", "ANT", "$30,00"],
    ["Tasa municipal", "Quito", "$15,50"],
  ];
  return (
    <div aria-hidden className="w-full max-w-sm rounded-xl border border-borde bg-white text-[13px] shadow-[0_12px_32px_-16px_rgb(32_120_194/0.3)]">
      <div className="flex items-center justify-between border-b border-borde px-4 py-3">
        <span className="font-mono font-semibold tracking-wide">PDA-1005</span>
        <Insignia tono="info">Listo para pagar</Insignia>
      </div>
      <ul className="divide-y divide-borde">
        {filas.map(([c, e, v]) => (
          <li key={c} className="flex items-center justify-between gap-3 px-4 py-2.5">
            <span>
              {c} <span className="text-texto-suave">· {e}</span>
            </span>
            <span className="font-mono tabular-nums">{v}</span>
          </li>
        ))}
      </ul>
      <div className="flex items-center justify-between rounded-b-xl border-t border-borde bg-celeste-claro px-4 py-3">
        <span className="font-semibold">Total, una sola orden</span>
        <span className="font-heading text-base tabular-nums">$165,90</span>
      </div>
    </div>
  );
}

/** Vista previa del panel del personal (datos ficticios): la bitácora encadenada. */
function VistaBitacora() {
  const filas = [
    ["08:31", "rtv1", "Registró RTV aprobada", "PDA-1005"],
    ["08:44", "ventanilla1", "Cerró la matrícula", "PDA-1005"],
    ["09:02", "supervisor1", "Aprobó una prórroga", "PDB-2003"],
  ];
  return (
    <div aria-hidden className="w-full max-w-sm rounded-xl border border-borde bg-white text-[13px] shadow-[0_12px_32px_-16px_rgb(32_120_194/0.3)]">
      <div className="flex items-center justify-between border-b border-borde px-4 py-3">
        <span className="font-semibold">Bitácora de hoy</span>
        <Insignia tono="exito">Cadena íntegra</Insignia>
      </div>
      <ul className="divide-y divide-borde">
        {filas.map(([h, u, a, p]) => (
          <li key={h} className="grid grid-cols-[3rem_1fr_auto] items-center gap-2 px-4 py-2.5">
            <span className="font-mono text-texto-suave">{h}</span>
            <span>
              {a} <span className="text-texto-suave">· {u}</span>
            </span>
            <span className="font-mono text-texto-suave">{p}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Pantallas de acceso: panel gris muy claro con retícula de puntos, la propuesta de valor y una vista previa del producto a la
 * izquierda (escritorio) y el formulario a la derecha. En móvil solo se ve el formulario.
 */
export function MarcoAcceso({ variante, children }: { variante: keyof typeof CONTENIDO; children: React.ReactNode }) {
  const c = CONTENIDO[variante];
  return (
    <div className="grid min-h-dvh bg-white lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
      <aside className="relative hidden flex-col overflow-hidden border-r border-borde bg-superficie px-12 py-10 lg:flex xl:px-16">
        <FondoPuntos />
        <Link href="/" className="relative w-fit rounded-md">
          <Marca detalle="titulo" />
        </Link>
        <div className="relative my-auto flex animate-in flex-col gap-10 py-10 duration-500 fade-in slide-in-from-bottom-2">
          <p className="font-heading text-[40px] leading-[1.1] text-texto xl:text-[48px]">
            {c.lineas[0]}
            <br />
            {c.lineas[1]} <PalabrasRotativas palabras={[...c.palabras]} className="text-celeste" />
            <span className="text-amarillo">.</span>
          </p>
          <ul className="flex max-w-md flex-col gap-4">
            {c.valores.map(({ icono: Icono, titulo, texto }, i) => (
              <li key={titulo} className="flex gap-3">
                <span className={`mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md ${[TONO_ICONO.celeste, TONO_ICONO.amarillo, TONO_ICONO.rojo][i]}`}>
                  <Icono aria-hidden className="size-4" />
                </span>
                <p className="text-texto-suave">
                  <span className="block font-semibold text-texto">{titulo}</span>
                  {texto}
                </p>
              </li>
            ))}
          </ul>
          {variante === "ciudadano" ? <VistaOrden /> : <VistaBitacora />}
        </div>
        <p className="relative text-xs text-texto-suave">Prototipo de hackathon para la ANT · Solo datos ficticios</p>
      </aside>

      <main className="flex min-h-dvh flex-col px-6 py-8 sm:px-10 lg:px-14 lg:py-12">
        <Link href="/" className="w-fit rounded-md lg:hidden">
          <Marca detalle="titulo" />
        </Link>
        <div className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-[420px]">{children}</div>
        </div>
      </main>
    </div>
  );
}
