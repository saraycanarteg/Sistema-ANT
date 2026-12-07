"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogIn } from "lucide-react";
import { BotonEnlace } from "@/components/app/Boton";
import { Marca } from "@/components/app/Marca";
import { inicioDe, useSesion } from "@/components/app/SesionProvider";

const ENLACES = [
  { href: "/tablero", etiqueta: "Disponibilidad" },
  { href: "/privacidad", etiqueta: "Privacidad" },
];

/**
 * Páginas sin sesión (inicio, tablero, privacidad): barra blanca con la marca y el acceso.
 * `ancho="lleno"` deja que la página arme sus propias franjas (el inicio).
 */
export function PaginaPublica({ children, ancho = "centrado" }: { children: React.ReactNode; ancho?: "centrado" | "lleno" }) {
  const { sesion } = useSesion();
  const ruta = usePathname();
  return (
    <div className="flex min-h-dvh flex-col bg-white">
      <header className="sticky top-0 z-40 border-b border-borde bg-white">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-3 px-4 md:px-8">
          <Link href="/" className="rounded-md">
            <Marca detalle="titulo" />
          </Link>
          <nav aria-label="Principal" className="flex items-center gap-1 sm:gap-2">
            {ENLACES.map((e) => (
              <Link
                key={e.href}
                href={e.href}
                aria-current={ruta === e.href ? "page" : undefined}
                className="hidden rounded-md px-2.5 py-2 text-sm font-semibold text-texto-suave hover:bg-realce hover:text-texto aria-[current=page]:text-azul sm:inline-flex"
              >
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
      <main id="contenido" className="flex flex-1 flex-col">
        {ancho === "lleno" ? children : <div className="mx-auto w-full max-w-6xl px-4 py-10 md:px-8 md:py-12">{children}</div>}
      </main>
      <footer className="border-t border-borde bg-superficie">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-3 px-4 py-5 text-[13px] text-texto-suave sm:flex-row sm:items-center sm:justify-between md:px-8">
          <span>Prototipo de hackathon para la ANT · Solo datos ficticios</span>
          <nav aria-label="Pie de página" className="flex flex-wrap gap-x-5 gap-y-2 font-semibold">
            {ENLACES.map((e) => (
              <Link key={e.href} href={e.href} className="hover:text-azul sm:hidden">
                {e.etiqueta}
              </Link>
            ))}
            <Link href="/staff/ingresar" className="hover:text-azul">
              Acceso del personal
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
