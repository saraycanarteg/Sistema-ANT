"use client";

import Link from "next/link";
import { LogIn } from "lucide-react";
import { BotonEnlace } from "@/components/app/Boton";
import { Marca } from "@/components/app/Marca";
import { inicioDe, useSesion } from "@/components/app/SesionProvider";

const ENLACES = [
  { href: "/tablero", etiqueta: "Disponibilidad" },
  { href: "/privacidad", etiqueta: "Privacidad" },
];

/** Páginas sin sesión (inicio, tablero, privacidad): barra con la marca y el acceso. */
export function PaginaPublica({ children }: { children: React.ReactNode }) {
  const { sesion } = useSesion();
  return (
    <div className="fondo-app flex min-h-dvh flex-col">
      <header className="sticky top-0 z-40 border-b border-borde bg-white/90 backdrop-blur-xl">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 md:px-8">
          <Link href="/" className="rounded-xl">
            <Marca detalle="titulo" />
          </Link>
          <nav aria-label="Principal" className="flex flex-wrap items-center gap-1">
            {ENLACES.map((e) => (
              <Link key={e.href} href={e.href} className="rounded-full px-3 py-2 text-sm font-medium text-texto hover:bg-azul-claro">
                {e.etiqueta}
              </Link>
            ))}
            {sesion ? (
              <BotonEnlace href={inicioDe(sesion)} className="ml-1">
                {sesion.roles.includes("ciudadano") ? "Mis trámites" : "Panel del personal"}
              </BotonEnlace>
            ) : (
              <BotonEnlace href="/ingresar" className="ml-1">
                <LogIn aria-hidden />
                Ingresar
              </BotonEnlace>
            )}
          </nav>
        </div>
      </header>
      <main id="contenido" className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 md:px-8">
        {children}
      </main>
      <footer className="border-t border-borde bg-white/70">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-xs text-texto-suave md:px-8">
          <span>Prototipo de hackathon para la ANT · Solo datos ficticios</span>
          <Link href="/staff/ingresar" className="hover:text-azul-oscuro hover:underline">
            Acceso del personal
          </Link>
        </div>
      </footer>
    </div>
  );
}
