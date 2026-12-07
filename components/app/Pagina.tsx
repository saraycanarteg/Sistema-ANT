import Link from "next/link";
import type { ErrorApi } from "@/lib/api";
import { Aviso } from "./Aviso";
import { Boton } from "./Boton";
import { TITULO_ERROR } from "./estados";

// Piezas de página con el estilo de Notion: migas arriba, título grande, propiedades y bloques planos.

export interface Miga {
  etiqueta: string;
  href?: string;
}

/** Encabezado consistente: migas de pan, título con estado y acción principal. */
export function EncabezadoPagina({
  titulo,
  descripcion,
  migas,
  accion,
  estado,
}: {
  titulo: string;
  descripcion?: React.ReactNode;
  migas?: Miga[];
  accion?: React.ReactNode;
  /** Insignia junto al título (p. ej. el estado del trámite). */
  estado?: React.ReactNode;
}) {
  return (
    <header className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {migas && (
          <nav aria-label="Ruta de navegación" className="mb-4">
            <ol className="flex flex-wrap items-center gap-0.5 text-[13px] text-texto-suave">
              {migas.map((m, i) => (
                <li key={m.etiqueta} className="flex items-center gap-0.5">
                  {i > 0 && (
                    <span aria-hidden className="px-0.5 text-borde-fuerte">
                      /
                    </span>
                  )}
                  {m.href ? (
                    <Link href={m.href} className="rounded px-1.5 py-1 hover:bg-realce hover:text-texto">
                      {m.etiqueta}
                    </Link>
                  ) : (
                    <span aria-current="page" className="px-1.5 py-1 text-texto">
                      {m.etiqueta}
                    </span>
                  )}
                </li>
              ))}
            </ol>
          </nav>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-heading text-[26px] leading-tight text-texto md:text-[30px]">{titulo}</h1>
          {estado}
        </div>
        {descripcion && <p className="mt-2 max-w-3xl text-[15px] leading-relaxed text-texto-suave">{descripcion}</p>}
      </div>
      {accion && <div className="flex shrink-0 flex-wrap items-center gap-2">{accion}</div>}
    </header>
  );
}

/** Bloque de contenido: blanco, borde fino, sin sombras ni bordes de color. */
export function Tarjeta({
  titulo,
  children,
  className = "",
  icono,
  accion,
}: {
  titulo?: string;
  children: React.ReactNode;
  className?: string;
  /** Ícono o indicador antes del título. */
  icono?: React.ReactNode;
  /** Acción o insignia alineada a la derecha del título. */
  accion?: React.ReactNode;
}) {
  return (
    <section className={`rounded-lg border border-borde bg-white p-5 md:p-6 ${className}`}>
      {(titulo || accion) && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          {titulo && (
            <h2 className="flex items-center gap-2 text-base font-semibold text-texto [&_svg]:size-[18px]">
              {icono}
              {titulo}
            </h2>
          )}
          {accion}
        </div>
      )}
      {children}
    </section>
  );
}

/** Propiedad de la página (como en Notion): etiqueta gris a la izquierda y valor a la derecha. */
export function Dato({
  etiqueta,
  valor,
  mono = false,
  icono,
}: {
  etiqueta: string;
  valor: React.ReactNode;
  mono?: boolean;
  icono?: React.ReactNode;
}) {
  return (
    <div className="grid grid-cols-[minmax(0,7.5rem)_minmax(0,1fr)] items-start gap-3 py-1.5 leading-6">
      <dt className="flex min-h-6 items-center gap-2 text-texto-suave [&_svg]:size-4 [&_svg]:shrink-0">
        {icono}
        {etiqueta}
      </dt>
      <dd className={`min-w-0 break-words text-texto ${mono ? "font-mono text-[13px]" : ""}`}>{valor}</dd>
    </div>
  );
}

export function Cargando({ texto = "Cargando…" }: { texto?: string }) {
  return (
    <div role="status" className="flex items-center gap-3 py-10 text-texto-suave">
      <span aria-hidden className="size-4 animate-spin rounded-full border-2 border-celeste border-t-transparent" />
      {texto}
    </div>
  );
}

/** Error de la API con título por código (components/app/estados.ts) y el detalle del servidor. */
export function AvisoError({ error, reintentar }: { error: ErrorApi; reintentar?: () => void }) {
  return (
    <Aviso
      tono="error"
      titulo={TITULO_ERROR[error.codigo] ?? "No se pudo completar"}
      accion={
        reintentar && (
          <Boton variante="contorno" onClick={reintentar}>
            Reintentar
          </Boton>
        )
      }
    >
      {error.message}
    </Aviso>
  );
}

export function Vacio({ titulo, children, icono }: { titulo: string; children?: React.ReactNode; icono?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-lg bg-superficie px-6 py-10 text-center">
      {icono && <span className="mb-3 text-texto-suave [&_svg]:size-6">{icono}</span>}
      <p className="font-semibold">{titulo}</p>
      {children && <div className="mt-1 max-w-md text-texto-suave">{children}</div>}
    </div>
  );
}

export function formatoFecha(iso: string, conHora = false) {
  return new Date(iso).toLocaleString("es-EC", {
    dateStyle: "medium",
    ...(conHora ? { timeStyle: "short" } : {}),
  });
}

/** Fecha YYYY-MM-DD de un turno, sin desfase de zona horaria. */
export function formatoDia(fecha: string) {
  return new Date(`${fecha}T12:00:00`).toLocaleDateString("es-EC", { weekday: "long", day: "numeric", month: "long" });
}
