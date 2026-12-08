"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { LogOut, Menu, PanelLeft, X } from "lucide-react";
import { BannerContingencia } from "./BannerContingencia";
import { FondoLineas } from "./Fondo";
import { Marca } from "./Marca";
import { NAVEGACION, type Area, type ItemNav } from "./navegacion";
import { Cargando } from "./Pagina";
import { inicioDe, ROL_ETIQUETA, useSesion } from "./SesionProvider";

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
 * Estructura autenticada al estilo de Notion: menú lateral claro con los módulos que permite el rol
 * y el contenido sobre blanco. En escritorio el menú se pliega a iconos; en móvil es un panel
 * deslizable con barra superior. Sin sesión del área, manda a su pantalla de ingreso.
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
    <div className="flex h-dvh overflow-hidden bg-white">
      <a
        href="#contenido"
        className="sr-only-focusable fixed top-2 left-2 z-50 rounded-md bg-celeste px-4 py-2 font-medium text-white"
      >
        Saltar al contenido principal
      </a>

      <aside
        className={`hidden shrink-0 border-r border-borde bg-white transition-[width] duration-200 md:flex ${plegada ? "w-[60px]" : "w-60"}`}
      >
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
          <aside id="menu-movil" className="absolute inset-y-0 left-0 flex w-72 animate-in border-r border-borde bg-white shadow-xl duration-200 slide-in-from-left">
            <Sidebar area={area} plegada={false} alCerrar={() => setMovilAbierto(false)} />
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-2 border-b border-borde px-3 md:hidden">
          <button
            type="button"
            aria-expanded={movilAbierto}
            aria-controls="menu-movil"
            onClick={() => setMovilAbierto(true)}
            className="inline-flex size-10 items-center justify-center rounded-md text-texto hover:bg-realce"
          >
            <Menu aria-hidden className="size-5" />
            <span className="sr-only">Abrir menú</span>
          </button>
          <Marca detalle="titulo" />
        </header>
        <main id="contenido" tabIndex={-1} className="relative min-w-0 flex-1 overflow-y-auto">
          <div className="relative min-h-full">
            <FondoLineas />
            <div className="relative mx-auto w-full max-w-7xl px-4 py-7 sm:px-6 md:px-10 md:py-10">
              <BannerContingencia />
              {/* Entrada suave en cada cambio de página. */}
              <div key={ruta} className="animate-in duration-300 fade-in slide-in-from-bottom-1">
                {children}
              </div>
            </div>
          </div>
        </main>
      </div>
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
  // Sin el servicio de identidad la sesión llega sin nombre (sesion.degradada).
  const nombre = sesion.nombre || "Sesión verificada";
  const iniciales = nombre
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();
  const roles = sesion.roles.map((r) => ROL_ETIQUETA[r]).join(" · ");
  const base = `flex min-h-9 w-full items-center gap-2.5 rounded-md text-sm transition-colors duration-100 ${plegada ? "justify-center px-0" : "px-2.5"}`;
  const botonIcono =
    "inline-flex size-8 shrink-0 items-center justify-center rounded-md text-texto-suave hover:bg-realce hover:text-texto";

  return (
    <div className="flex min-h-0 w-full flex-col px-2 py-3">
      <div className={`mb-5 flex items-center gap-1 ${plegada ? "flex-col" : "justify-between"}`}>
        <Link href={inicioDe(sesion)} className="min-w-0 rounded-md p-1 hover:bg-realce">
          <Marca detalle={plegada ? "icono" : "titulo"} />
        </Link>
        {alPlegar && (
          <button
            type="button"
            onClick={alPlegar}
            aria-label={plegada ? "Expandir menú" : "Plegar menú"}
            title={plegada ? "Expandir menú" : "Plegar menú"}
            className={botonIcono}
          >
            <PanelLeft aria-hidden className="size-[18px]" />
          </button>
        )}
        {alCerrar && (
          <button type="button" onClick={alCerrar} aria-label="Cerrar menú" className={botonIcono}>
            <X aria-hidden className="size-[18px]" />
          </button>
        )}
      </div>

      {!plegada && <p className="rotulo px-2.5 pb-1.5">{area === "personal" ? "Panel" : "Mis gestiones"}</p>}
      <nav aria-label="Menú principal" className="min-h-0 flex-1 overflow-y-auto">
        <ul className="flex flex-col gap-0.5">
          {items.map((item) => {
            const Icono = item.icono;
            const activo = esActivo(item, ruta);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={activo ? "page" : undefined}
                  title={plegada ? item.etiqueta : undefined}
                  className={`${base} ${
                    activo ? "bg-celeste-claro font-semibold text-celeste-oscuro" : "text-texto-suave hover:bg-realce hover:text-texto"
                  }`}
                >
                  <Icono aria-hidden className={`size-[18px] shrink-0 ${activo ? "text-celeste" : ""}`} />
                  <span className={plegada ? "sr-only" : "truncate"}>{item.etiqueta}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="mt-4 flex flex-col gap-1 border-t border-borde pt-3">
        <div className={`flex items-center gap-2.5 py-1.5 ${plegada ? "justify-center" : "px-2"}`}>
          <span
            aria-hidden
            title={plegada ? `${nombre} · ${roles}` : undefined}
            className="flex size-8 shrink-0 items-center justify-center rounded-full bg-amarillo text-xs font-bold text-cafe"
          >
            {iniciales}
          </span>
          <div className={plegada ? "sr-only" : "min-w-0 leading-tight"}>
            <p className="truncate text-sm font-semibold text-texto">{nombre}</p>
            <p className="truncate text-xs text-texto-suave">{roles}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => salir()}
          title={plegada ? "Cerrar sesión" : undefined}
          className={`${base} text-texto-suave hover:bg-realce hover:text-texto`}
        >
          <LogOut aria-hidden className="size-[18px] shrink-0" />
          <span className={plegada ? "sr-only" : undefined}>Cerrar sesión</span>
        </button>
      </div>
    </div>
  );
}
