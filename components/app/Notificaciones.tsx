"use client";

import { createContext, useCallback, useContext, useState } from "react";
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

const ESTILO: Record<Tono, string> = {
  exito: "border-verde bg-verde-claro",
  error: "border-rojo bg-rojo-claro",
  info: "border-azul bg-azul-claro",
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
          <div key={n.id} className={`flex items-start gap-3 rounded-lg border-l-4 p-4 shadow-lg ${ESTILO[n.tono]}`}>
            <div className="flex flex-1 flex-col items-start gap-3">
              <p className="text-sm font-medium">{n.texto}</p>
              {n.accion && (
                <BotonEnlace href={n.accion.href} onClick={() => cerrar(n.id)}>
                  {n.accion.etiqueta}
                </BotonEnlace>
              )}
            </div>
            <button
              type="button"
              onClick={() => cerrar(n.id)}
              aria-label="Cerrar notificación"
              className="rounded px-1 text-texto-suave hover:text-texto"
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
