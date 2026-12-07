"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogIn } from "lucide-react";
import { AppShell } from "@/components/app/AppShell";
import { BotonEnlace } from "@/components/app/Boton";
import { FondoLineas } from "@/components/app/Fondo";
import { Marca } from "@/components/app/Marca";
import { useSesion } from "@/components/app/SesionProvider";

const ENLACES = [
  { href: "/tablero", etiqueta: "Disponibilidad" },
  { href: "/privacidad", etiqueta: "Privacidad" },
];

/**
 * Páginas públicas (inicio, tablero, privacidad). Con sesión iniciada se muestran dentro de la
 * estructura con menú lateral (nunca desaparece el menú); sin sesión, con la barra pública.
 * `ancho="lleno"` deja que la página arme sus propias franjas (el inicio).
 */
export function PaginaPublica({ children, ancho = "centrado" }: { children: React.ReactNode; ancho?: "centrado" | "lleno" }) {
  const { sesion } = useSesion();
  const ruta = usePathname();

  if (sesion) {
    return <AppShell area={sesion.roles.includes("ciudadano") ? "ciudadano" : "personal"}>{children}</AppShell>;
  }

  return (
    <div className="flex min-h-dvh flex-col bg-white">
      <header className="sticky top-0 z-40 border-b border-borde bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-3 px-4 md:px-8">
          <Link href="/" className="rounded-md">
            <Marca detalle="titulo" />
          </Link>
          <nav aria-label="Principal" className="flex items-center gap-1 sm:gap-2">
            {ENLACES.map((e) => (
              <Link
                key={e.href}
                href={e.href}
                aria-current={ruta === e.href ? "page" : undefined}
                className="hidden rounded-md px-2.5 py-2 text-sm font-semibold text-texto-suave transition-colors hover:bg-realce hover:text-texto aria-[current=page]:text-celeste sm:inline-flex"
              >
                {e.etiqueta}
              </Link>
            ))}
            <BotonEnlace href="/ingresar" className="ml-1">
              <LogIn aria-hidden />
              Ingresar
            </BotonEnlace>
          </nav>
        </div>
      </header>
      <main id="contenido" className="relative flex flex-1 flex-col">
        {ancho === "lleno" ? (
          children
        ) : (
          <>
            <FondoLineas />
            <div className="relative mx-auto w-full max-w-7xl animate-in px-4 py-10 duration-300 fade-in slide-in-from-bottom-1 md:px-8 md:py-12">
              {children}
            </div>
          </>
        )}
      </main>
      <footer className="border-t border-borde bg-white">
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-3 px-4 py-5 text-[13px] text-texto-suave sm:flex-row sm:items-center sm:justify-between md:px-8">
          <span className="flex items-center gap-2">
            <span aria-hidden className="flex gap-1">
              <span className="size-1.5 rounded-full bg-celeste" />
              <span className="size-1.5 rounded-full bg-amarillo" />
              <span className="size-1.5 rounded-full bg-rojo" />
            </span>
            Prototipo de hackathon para la ANT · Solo datos ficticios
          </span>
          <nav aria-label="Pie de página" className="flex flex-wrap gap-x-5 gap-y-2 font-semibold">
            {ENLACES.map((e) => (
              <Link key={e.href} href={e.href} className="hover:text-celeste sm:hidden">
                {e.etiqueta}
              </Link>
            ))}
            <Link href="/staff/ingresar" className="hover:text-celeste">
              Acceso del personal
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
