import { Check } from "lucide-react";
import { ESTADO_INFO, ESTADOS_DETENIDOS, PASOS, pasoActual, type EstadoTramite } from "./estados";

/** Línea de progreso del trámite: siempre se sabe en qué paso está y cuál sigue. */
export function ProgresoTramite({ estado, exento = false }: { estado: EstadoTramite; exento?: boolean }) {
  const actual = pasoActual(estado);
  const detenida = ESTADOS_DETENIDOS.includes(estado);
  const pasos = PASOS.map((p) => (exento && p === "Revisión técnica" ? "Ventanilla" : p));

  return (
    <div>
      <ol className="grid gap-x-2 gap-y-2.5 sm:grid-cols-5" aria-label="Progreso del trámite">
        {pasos.map((paso, i) => {
          const hecho = i < actual;
          const esActual = i === actual;
          return (
            <li key={paso} className="flex items-center gap-2.5 sm:flex-col sm:items-stretch sm:gap-2" aria-current={esActual ? "step" : undefined}>
              <div className="flex items-center gap-2">
                <span
                  aria-hidden
                  className={`flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${
                    hecho
                      ? "bg-celeste text-white"
                      : esActual
                        ? detenida
                          ? "bg-rojo-claro text-rojo ring-2 ring-rojo"
                          : "bg-white text-celeste ring-2 ring-celeste"
                        : "bg-realce text-texto-suave"
                  }`}
                >
                  {hecho ? <Check className="size-3.5" strokeWidth={3} /> : i + 1}
                </span>
                {i < pasos.length - 1 && (
                  <span aria-hidden className={`hidden h-px flex-1 sm:block ${hecho ? "bg-celeste" : "bg-borde"}`} />
                )}
              </div>
              <span className={`text-[13px] ${esActual ? "font-semibold text-texto" : hecho ? "text-texto" : "text-texto-suave"}`}>
                {paso}
                <span className="sr-only">{hecho ? " (completado)" : esActual ? " (paso actual)" : " (pendiente)"}</span>
              </span>
            </li>
          );
        })}
      </ol>
      {detenida && (
        <p className="mt-4 text-sm font-medium text-rojo">
          <span aria-hidden>✕ </span>
          {ESTADO_INFO[estado].etiqueta}. {ESTADO_INFO[estado].ayuda}
        </p>
      )}
    </div>
  );
}
