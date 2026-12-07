"use client";

import { useEffect, useId, useRef } from "react";

/**
 * Diálogo modal accesible basado en <dialog> nativo: atrapa el foco,
 * se cierra con Esc y devuelve el foco al elemento que lo abrió.
 */
export function Dialogo({
  abierto,
  titulo,
  alCerrar,
  children,
  pie,
}: {
  abierto: boolean;
  titulo: string;
  alCerrar: () => void;
  children: React.ReactNode;
  pie?: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const idTitulo = useId();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (abierto && !d.open) d.showModal();
    if (!abierto && d.open) d.close();
  }, [abierto]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={idTitulo}
      onClose={alCerrar}
      className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-xl border border-borde bg-white p-0 text-texto shadow-2xl shadow-black/10"
    >
      <div className="flex items-start justify-between gap-4 px-6 pt-5 pb-1">
        <h2 id={idTitulo} className="font-heading text-lg text-texto">
          {titulo}
        </h2>
        <button
          type="button"
          onClick={alCerrar}
          className="-m-1.5 flex size-8 items-center justify-center rounded-md text-texto-suave hover:bg-realce hover:text-texto"
          aria-label="Cerrar"
        >
          <span aria-hidden>✕</span>
        </button>
      </div>
      <div className="px-6 py-4">{children}</div>
      {pie && <div className="flex flex-wrap justify-end gap-2 px-6 pt-2 pb-5">{pie}</div>}
    </dialog>
  );
}
