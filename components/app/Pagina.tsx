import Link from "next/link";
import { ArrowLeft, ChevronRight } from "lucide-react";
import type { ErrorApi } from "@/lib/api";
import { Aviso } from "./Aviso";
import { Boton } from "./Boton";
import { TITULO_ERROR } from "./estados";

// Piezas de página del prototipo del hackathon (shared/ui/Pagina.tsx), sin el tutorial guiado.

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
  // «Volver» lleva al nivel inmediatamente anterior que tenga enlace (la lista de donde se abrió).
  const anterior = migas?.slice(0, -1).findLast((m) => m.href);
  return (
    <header className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {migas && (
          <nav aria-label="Ruta de navegación" className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
            {anterior?.href && (
              <Link
                href={anterior.href}
                className="-ml-2 inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 font-medium text-azul-oscuro hover:bg-azul-claro"
              >
                <ArrowLeft aria-hidden className="size-4" />
                Volver a {anterior.etiqueta}
              </Link>
            )}
            <ol className="hidden flex-wrap items-center gap-1.5 text-texto-suave sm:flex sm:border-l sm:border-borde sm:pl-3">
              {migas.map((m, i) => (
                <li key={m.etiqueta} className="flex items-center gap-1.5">
                  {i > 0 && <ChevronRight aria-hidden className="size-3.5 shrink-0" />}
                  {m.href ? (
                    <Link href={m.href} className="underline-offset-2 hover:text-azul-oscuro hover:underline">
                      {m.etiqueta}
                    </Link>
                  ) : (
                    <span aria-current="page" className="font-medium text-texto">
                      {m.etiqueta}
                    </span>
                  )}
                </li>
              ))}
            </ol>
          </nav>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold tracking-tight text-texto">{titulo}</h1>
          {estado}
        </div>
        {descripcion && <p className="mt-1 max-w-4xl text-sm text-texto-suave">{descripcion}</p>}
      </div>
      {accion && <div className="flex shrink-0 flex-wrap items-center gap-2">{accion}</div>}
    </header>
  );
}

export function Tarjeta({
  titulo,
  children,
  className = "",
  acento,
  icono,
  accion,
}: {
  titulo?: string;
  children: React.ReactNode;
  className?: string;
  acento?: "azul" | "verde" | "amarillo" | "rojo";
  /** Ícono o indicador antes del título. */
  icono?: React.ReactNode;
  /** Acción o insignia alineada a la derecha del título. */
  accion?: React.ReactNode;
}) {
  const borde = acento
    ? { azul: "border-t-azul", verde: "border-t-verde", amarillo: "border-t-amarillo", rojo: "border-t-rojo" }[acento]
    : "";
  return (
    <section className={`rounded-xl border border-borde bg-white p-5 ${acento ? `border-t-4 ${borde}` : ""} ${className}`}>
      {(titulo || accion) && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          {titulo && (
            <h2 className="flex items-center gap-2.5 text-base font-semibold text-texto">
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

/** Dato destacado con etiqueta en mayúsculas monoespaciadas. */
export function Dato({ etiqueta, valor, mono = false }: { etiqueta: string; valor: React.ReactNode; mono?: boolean }) {
  return (
    <div className="rounded-lg bg-superficie px-4 py-3">
      <dt className="font-mono text-[11px] tracking-wide text-texto-suave uppercase">{etiqueta}</dt>
      <dd className={`mt-1 text-base font-medium break-words ${mono ? "font-mono text-sm" : ""}`}>{valor}</dd>
    </div>
  );
}

export function Cargando({ texto = "Cargando…" }: { texto?: string }) {
  return (
    <div role="status" className="flex items-center gap-3 py-10 text-texto-suave">
      <span aria-hidden className="size-5 animate-spin rounded-full border-2 border-azul border-t-transparent" />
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

export function Vacio({ titulo, children }: { titulo: string; children?: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-borde bg-superficie px-6 py-8 text-center">
      <p className="font-medium">{titulo}</p>
      {children && <div className="mt-1 text-texto-suave">{children}</div>}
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
