import { ESTADO_INFO, type EstadoTramite, type TonoEstado } from "@/components/app/estados";

const TONOS: Record<TonoEstado, string> = {
  info: "bg-azul-claro text-azul-oscuro",
  exito: "bg-verde-claro text-verde",
  aviso: "bg-amarillo-claro text-ambar-texto",
  error: "bg-rojo-claro text-rojo",
  neutro: "bg-superficie text-texto-suave",
};

// Además del color, cada tono lleva un símbolo (WCAG 1.4.1: no depender solo del color).
const ICONO: Record<TonoEstado, string> = { info: "●", exito: "✓", aviso: "◐", error: "✕", neutro: "○" };

/** Etiqueta compacta en mayúsculas monoespaciadas (estado, validaciones, avisos breves). */
export function Insignia({ tono, children, icono }: { tono: TonoEstado; children: React.ReactNode; icono?: React.ReactNode }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 font-mono text-[11px] font-medium tracking-wide whitespace-nowrap uppercase [&_svg]:size-3.5 ${TONOS[tono]}`}
    >
      {icono ?? <span aria-hidden>{ICONO[tono]}</span>}
      {children}
    </span>
  );
}

export function EstadoInsignia({ estado }: { estado: EstadoTramite }) {
  const info = ESTADO_INFO[estado];
  return (
    <span title={info.ayuda}>
      <Insignia tono={info.tono} icono={<span aria-hidden>●</span>}>
        {info.etiqueta}
      </Insignia>
    </span>
  );
}
