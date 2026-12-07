"use client";

import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

/**
 * Palabra destacada que rota cada `duracion` ms con una entrada suave (respeta
 * prefers-reduced-motion desde globals.css). Para lectores de pantalla se lee la lista completa.
 */
export function PalabrasRotativas({
  palabras,
  duracion = 2800,
  className,
}: {
  palabras: string[];
  duracion?: number;
  className?: string;
}) {
  const [indice, setIndice] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setIndice((i) => (i + 1) % palabras.length), duracion);
    return () => clearInterval(t);
  }, [palabras.length, duracion]);

  return (
    <>
      <span className="sr-only">{palabras.join(", ")}</span>
      <span
        key={indice}
        aria-hidden
        className={cn("inline-block animate-in duration-500 fade-in slide-in-from-bottom-3", className)}
      >
        {palabras[indice]}
      </span>
    </>
  );
}
