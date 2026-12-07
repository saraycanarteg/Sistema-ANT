"use client";

import { createContext, useCallback, useContext, useState } from "react";
import { CircleCheck, CircleX, Info } from "lucide-react";
import { BotonEnlace } from "./Boton";

type Tono = "exito" | "error" | "info";
/** Siguiente paso que ofrece la notificación (un enlace dentro de la app). */
export interface AccionNotificacion {
  etiqueta: string;
  href: string;
}
interface Notificacion {
  id: number;
  tono: Tono;
  texto: string;
  accion?: AccionNotificacion;
}

/** Con acción dura más: hay que dar tiempo a leerla y pulsar el botón. */
const DURACION_MS = 6000;
const DURACION_CON_ACCION_MS = 15000;

const Ctx = createContext<(texto: string, tono?: Tono, accion?: AccionNotificacion) => void>(() => undefined);

// Sobre fondo oscuro: el tono va en el ícono (y el texto lo dice), no en un borde de color.
const ICONO: Record<Tono, React.ReactNode> = {
  exito: <CircleCheck className="text-verde-claro" />,
  error: <CircleX className="text-rojo-claro" />,
  info: <Info className="text-celeste-medio" />,
};

/** Retroalimentación inmediata tras cada acción, anunciada por lectores de pantalla. */
export function NotificacionesProvider({ children }: { children: React.ReactNode }) {
  const [lista, setLista] = useState<Notificacion[]>([]);

  const cerrar = useCallback((id: number) => setLista((l) => l.filter((n) => n.id !== id)), []);

  const notificar = useCallback(
    (texto: string, tono: Tono = "exito", accion?: AccionNotificacion) => {
      const id = Date.now() + Math.random();
      setLista((l) => [...l, { id, tono, texto, accion }]);
      setTimeout(() => cerrar(id), accion ? DURACION_CON_ACCION_MS : DURACION_MS);
    },
    [cerrar],
  );

  return (
    <Ctx.Provider value={notificar}>
      {children}
      <div aria-live="polite" role="status" className="fixed right-4 bottom-4 z-50 flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-2">
        {lista.map((n) => (
          <div
            key={n.id}
            className="flex animate-in items-start gap-3 rounded-lg bg-texto px-4 py-3 text-white shadow-xl shadow-black/15 duration-200 fade-in slide-in-from-bottom-2"
          >
            <span aria-hidden className="mt-0.5 shrink-0 [&_svg]:size-[18px]">
              {ICONO[n.tono]}
            </span>
            <div className="flex flex-1 flex-col items-start gap-3">
              <p className="text-sm font-medium">{n.texto}</p>
              {n.accion && (
                <BotonEnlace href={n.accion.href} variante="contorno" onClick={() => cerrar(n.id)}>
                  {n.accion.etiqueta}
                </BotonEnlace>
              )}
            </div>
            <button
              type="button"
              onClick={() => cerrar(n.id)}
              aria-label="Cerrar notificación"
              className="-mr-1 flex size-7 items-center justify-center rounded text-white/60 hover:bg-white/10 hover:text-white"
            >
              <span aria-hidden>✕</span>
            </button>
          </div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export const useNotificar = () => useContext(Ctx);
