import { useId } from "react";

const CONTROL =
  "min-h-10 w-full rounded-md border border-borde-fuerte bg-white px-3 py-2 text-sm text-texto transition-colors duration-100 placeholder:text-texto-suave/80 hover:bg-superficie focus:bg-white aria-[invalid=true]:border-rojo";

interface CampoBase {
  etiqueta: string;
  ayuda?: string;
  error?: string;
  obligatorio?: boolean;
}

function Envoltura({
  id,
  etiqueta,
  ayuda,
  error,
  obligatorio,
  children,
}: CampoBase & { id: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[13px] font-semibold">
        {etiqueta}
        {obligatorio && (
          <span className="text-rojo" aria-hidden>
            {" "}*
          </span>
        )}
      </label>
      {ayuda && (
        <p id={`${id}-ayuda`} className="text-xs text-texto-suave">
          {ayuda}
        </p>
      )}
      {children}
      {error && (
        <p id={`${id}-error`} className="text-xs font-medium text-rojo">
          <span aria-hidden>✕ </span>
          {error}
        </p>
      )}
    </div>
  );
}

function describedBy(id: string, ayuda?: string, error?: string) {
  return [ayuda && `${id}-ayuda`, error && `${id}-error`].filter(Boolean).join(" ") || undefined;
}

export function Campo({
  etiqueta,
  ayuda,
  error,
  obligatorio,
  ...input
}: CampoBase & React.InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <Envoltura {...{ id, etiqueta, ayuda, error, obligatorio }}>
      <input
        id={id}
        required={obligatorio}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy(id, ayuda, error)}
        className={CONTROL}
        {...input}
      />
    </Envoltura>
  );
}

export function AreaTexto({
  etiqueta,
  ayuda,
  error,
  obligatorio,
  ...area
}: CampoBase & React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = useId();
  return (
    <Envoltura {...{ id, etiqueta, ayuda, error, obligatorio }}>
      <textarea
        id={id}
        rows={4}
        required={obligatorio}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy(id, ayuda, error)}
        className={CONTROL}
        {...area}
      />
    </Envoltura>
  );
}

export function Selector({
  etiqueta,
  ayuda,
  error,
  obligatorio,
  children,
  ...select
}: CampoBase & React.SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useId();
  return (
    <Envoltura {...{ id, etiqueta, ayuda, error, obligatorio }}>
      <select
        id={id}
        required={obligatorio}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy(id, ayuda, error)}
        className={CONTROL}
        {...select}
      >
        {children}
      </select>
    </Envoltura>
  );
}

export function Casilla({
  etiqueta,
  descripcion,
  ...input
}: { etiqueta: React.ReactNode; descripcion?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <div className="flex items-start gap-3">
      <input
        id={id}
        type="checkbox"
        className="mt-0.5 size-4 shrink-0 accent-celeste-oscuro"
        aria-describedby={descripcion ? `${id}-desc` : undefined}
        {...input}
      />
      <label htmlFor={id} className="cursor-pointer">
        <span className="font-medium">{etiqueta}</span>
        {descripcion && (
          <span id={`${id}-desc`} className="block text-xs text-texto-suave">
            {descripcion}
          </span>
        )}
      </label>
    </div>
  );
}
