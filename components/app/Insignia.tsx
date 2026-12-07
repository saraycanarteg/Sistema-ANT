import { ESTADO_INFO, type EstadoTramite, type TonoEstado } from "@/components/app/estados";

const TONOS: Record<TonoEstado, string> = {
  info: "bg-celeste-claro text-celeste-oscuro",
  exito: "bg-verde-claro text-verde",
  aviso: "bg-amarillo-claro text-cafe",
  error: "bg-rojo-claro text-rojo",
  neutro: "bg-realce text-texto-suave",
};

// Además del color, cada tono lleva un símbolo (WCAG 1.4.1: no depender solo del color).
const ICONO: Record<TonoEstado, string> = { info: "●", exito: "✓", aviso: "◐", error: "✕", neutro: "○" };

/** Etiqueta compacta, como las de una base de datos de Notion (estado, validaciones, avisos breves). */
export function Insignia({ tono, children, icono }: { tono: TonoEstado; children: React.ReactNode; icono?: React.ReactNode }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded px-1.5 py-0.5 text-xs font-medium whitespace-nowrap [&_svg]:size-3.5 ${TONOS[tono]}`}
    >
      {icono ?? (
        <span aria-hidden className="text-[10px]">
          {ICONO[tono]}
        </span>
      )}
      {children}
    </span>
  );
}

export function EstadoInsignia({ estado }: { estado: EstadoTramite }) {
  const info = ESTADO_INFO[estado];
  return (
    <span title={info.ayuda}>
      <Insignia tono={info.tono}>{info.etiqueta}</Insignia>
    </span>
  );
}
