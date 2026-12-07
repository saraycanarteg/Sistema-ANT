"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { LogOut, Menu, PanelLeft, X } from "lucide-react";
import { BannerContingencia } from "./BannerContingencia";
import { Marca } from "./Marca";
import { NAVEGACION, type Area, type ItemNav } from "./navegacion";
import { Cargando } from "./Pagina";
import { inicioDe, ROL_ETIQUETA, useSesion } from "./SesionProvider";

// Estructura con menú del prototipo del hackathon (shared/layout/AppShell.tsx), por área y rol.

/** Preferencia de la sidebar plegada: solo comodidad del navegador, puede no estar disponible. */
const CLAVE_PLEGADA = "ant.sidebar-plegada";

function leerPlegada(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(CLAVE_PLEGADA) === "1";
  } catch {
    return false;
  }
}

function guardarPlegada(valor: boolean) {
  try {
    window.localStorage.setItem(CLAVE_PLEGADA, valor ? "1" : "0");
  } catch {
    /* almacenamiento bloqueado: la preferencia no se recuerda */
  }
}

function esActivo(item: ItemNav, ruta: string) {
  return ruta === item.href || Boolean(item.prefijos?.some((p) => ruta.startsWith(p))) || Boolean(item.patron?.test(ruta));
}

/**
 * Estructura autenticada: sidebar con los módulos que permite el rol (sin barra superior) y el
 * contenido en una tarjeta blanca. En escritorio la sidebar se pliega a iconos; en móvil es un
 * panel deslizable. Sin sesión del área, manda a su pantalla de ingreso.
 */
export function AppShell({ area, children }: { area: Area; children: React.ReactNode }) {
  const { sesion, cargando } = useSesion();
  const ruta = usePathname();
  const router = useRouter();
  const [plegada, setPlegada] = useState(leerPlegada);
  const [movilAbierto, setMovilAbierto] = useState(false);

  const esPersonal = Boolean(sesion && !sesion.roles.includes("ciudadano"));
  const enSuArea = sesion !== null && (area === "personal") === esPersonal;

  useEffect(() => {
    if (cargando) return;
    if (!sesion) router.replace(area === "personal" ? "/staff/ingresar" : "/ingresar");
    else if (!enSuArea) router.replace(inicioDe(sesion));
  }, [cargando, sesion, enSuArea, area, router]);

  // Cerrar el panel móvil al navegar.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setMovilAbierto(false), [ruta]);

  useEffect(() => {
    if (!movilAbierto) return;
    const alPresionar = (e: KeyboardEvent) => e.key === "Escape" && setMovilAbierto(false);
    document.addEventListener("keydown", alPresionar);
    return () => document.removeEventListener("keydown", alPresionar);
  }, [movilAbierto]);

  // Mientras se verifica la sesión se dibuja la página (así la prerenderiza Next y la navegación es
  // instantánea); solo se oculta cuando ya se sabe que no hay sesión del área y se está redirigiendo.
  if (!cargando && !enSuArea) {
    return (
      <main className="mx-auto max-w-md px-4">
        <Cargando texto="Verificando tu sesión…" />
      </main>
    );
  }

  function alternarPlegada() {
    setPlegada((v) => {
      guardarPlegada(!v);
      return !v;
    });
  }

  return (
    <div className="fondo-app flex h-dvh overflow-hidden">
      <a
        href="#contenido"
        className="sr-only-focusable fixed top-2 left-2 z-50 rounded-md bg-azul-oscuro px-4 py-2 font-medium text-white"
      >
        Saltar al contenido principal
      </a>

      <aside className={`hidden shrink-0 transition-[width] duration-200 md:flex ${plegada ? "w-[76px]" : "w-64"}`}>
        <Sidebar area={area} plegada={plegada} alPlegar={alternarPlegada} />
      </aside>

      {movilAbierto && (
        <div className="fixed inset-0 z-40 md:hidden">
          <button
            type="button"
            aria-label="Cerrar menú"
            className="absolute inset-0 bg-texto/30"
            onClick={() => setMovilAbierto(false)}
          />
          <aside id="menu-movil" className="fondo-app absolute inset-y-0 left-0 flex w-72 shadow-xl">
            <Sidebar area={area} plegada={false} alCerrar={() => setMovilAbierto(false)} />
          </aside>
        </div>
      )}

      <button
        type="button"
        aria-expanded={movilAbierto}
        aria-controls="menu-movil"
        onClick={() => setMovilAbierto(true)}
        className="fixed top-3 left-3 z-30 inline-flex size-10 items-center justify-center rounded-full border border-borde bg-white text-texto shadow-sm md:hidden"
      >
        <Menu aria-hidden className="size-5" />
        <span className="sr-only">Abrir menú</span>
      </button>

      <main
        id="contenido"
        tabIndex={-1}
        className="relative min-w-0 flex-1 overflow-y-auto bg-white md:my-2 md:mr-2 md:rounded-2xl md:border md:border-borde md:shadow-sm"
      >
        <div className="mx-auto w-full max-w-[1600px] px-4 pt-16 pb-8 md:px-8 md:pt-7">
          <BannerContingencia />
          {children}
        </div>
      </main>
    </div>
  );
}

function Sidebar({
  area,
  plegada,
  alPlegar,
  alCerrar,
}: {
  area: Area;
  plegada: boolean;
  /** Solo en escritorio. */
  alPlegar?: () => void;
  /** Solo en el panel móvil. */
  alCerrar?: () => void;
}) {
  const { sesion, tieneRol, salir } = useSesion();
  const ruta = usePathname();
  if (!sesion) return null;

  const items = NAVEGACION[area].filter((i) => tieneRol(...i.roles));
  const iniciales = sesion.nombre
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();
  const roles = sesion.roles.map((r) => ROL_ETIQUETA[r]).join(" · ");
  const base = `flex min-h-10 w-full items-center gap-3 rounded-full text-sm ${plegada ? "justify-center px-0" : "px-3.5"}`;

  return (
    <div className="flex min-h-0 w-full flex-col px-3 py-4">
      <div className={`mb-7 flex items-center gap-2 px-1 ${plegada ? "flex-col" : "justify-between"}`}>
        <Link href={inicioDe(sesion)} className="min-w-0 rounded-xl">
          <Marca detalle={plegada ? "icono" : "titulo"} />
        </Link>
        {alPlegar && (
          <button
            type="button"
            onClick={alPlegar}
            aria-label={plegada ? "Expandir menú" : "Plegar menú"}
            title={plegada ? "Expandir menú" : "Plegar menú"}
            className="inline-flex size-9 items-center justify-center rounded-lg text-texto-suave hover:bg-white/70 hover:text-texto"
          >
            <PanelLeft aria-hidden className="size-[18px]" />
          </button>
        )}
        {alCerrar && (
          <button
            type="button"
            onClick={alCerrar}
            aria-label="Cerrar menú"
            className="inline-flex size-9 items-center justify-center rounded-lg text-texto-suave hover:bg-white/70 hover:text-texto"
          >
            <X aria-hidden className="size-[18px]" />
          </button>
        )}
      </div>

      <nav aria-label="Menú principal" className="min-h-0 flex-1 overflow-y-auto">
        <ul className="flex flex-col gap-1">
          {items.map((item) => {
            const Icono = item.icono;
            const activo = esActivo(item, ruta);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={activo ? "page" : undefined}
                  title={plegada ? item.etiqueta : undefined}
                  className={`${base} transition-colors ${
                    activo ? "bg-white font-semibold text-azul shadow-md shadow-azul/15" : "text-texto hover:bg-white/70"
                  }`}
                >
                  <Icono aria-hidden className="size-[18px] shrink-0" />
                  <span className={plegada ? "sr-only" : "truncate"}>{item.etiqueta}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="mt-6 flex flex-col gap-4">
        <button
          type="button"
          onClick={() => salir()}
          title={plegada ? "Cerrar sesión" : undefined}
          className={`${base} text-texto hover:bg-white/60`}
        >
          <LogOut aria-hidden className="size-[18px] shrink-0" />
          <span className={plegada ? "sr-only" : undefined}>Cerrar sesión</span>
        </button>

        <div>
          {!plegada && <p className="mb-2 px-3.5 text-xs text-texto-suave">Cuenta</p>}
          <div className={`flex items-center gap-3 ${plegada ? "justify-center" : "px-2"}`}>
            <span
              aria-hidden
              title={plegada ? `${sesion.nombre} · ${roles}` : undefined}
              className="flex size-10 shrink-0 items-center justify-center rounded-full bg-azul-oscuro text-sm font-medium text-white"
            >
              {iniciales}
            </span>
            <div className={plegada ? "sr-only" : "min-w-0 leading-tight"}>
              <p className="truncate text-sm font-semibold text-texto">{sesion.nombre}</p>
              <p className="truncate text-xs text-texto-suave">{roles}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
