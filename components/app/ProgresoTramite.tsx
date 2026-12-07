import { ESTADO_INFO, ESTADOS_DETENIDOS, PASOS, pasoActual, type EstadoTramite } from "./estados";

/** Línea de progreso del trámite (ProgresoSolicitud del hackathon): siempre se sabe en qué paso está. */
export function ProgresoTramite({ estado, exento = false }: { estado: EstadoTramite; exento?: boolean }) {
  const actual = pasoActual(estado);
  const detenida = ESTADOS_DETENIDOS.includes(estado);
  const pasos = PASOS.map((p) => (exento && p === "Revisión técnica" ? "Ventanilla" : p));

  return (
    <div>
      <ol className="flex flex-wrap gap-y-3" aria-label="Progreso del trámite">
        {pasos.map((paso, i) => {
          const hecho = i < actual;
          const esActual = i === actual;
          return (
            <li key={paso} className="flex min-w-28 flex-1 items-center gap-2" aria-current={esActual ? "step" : undefined}>
              <span
                aria-hidden
                className={`flex size-8 shrink-0 items-center justify-center rounded-full border-2 text-sm font-semibold ${
                  hecho
                    ? "border-verde bg-verde text-white"
                    : esActual
                      ? detenida
                        ? "border-rojo bg-rojo-claro text-rojo"
                        : "border-azul bg-azul text-white"
                      : "border-borde bg-white text-texto-suave"
                }`}
              >
                {hecho ? "✓" : i + 1}
              </span>
              <span className={`text-sm ${esActual ? "font-semibold text-texto" : "text-texto-suave"}`}>
                {paso}
                <span className="sr-only">{hecho ? " (completado)" : esActual ? " (paso actual)" : " (pendiente)"}</span>
              </span>
              {i < pasos.length - 1 && <span aria-hidden className="mx-1 hidden h-0.5 flex-1 bg-borde md:block" />}
            </li>
          );
        })}
      </ol>
      {detenida && (
        <p className="mt-3 text-sm font-medium text-rojo">
          Estado actual: {ESTADO_INFO[estado].etiqueta}. {ESTADO_INFO[estado].ayuda}
        </p>
      )}
    </div>
  );
}
