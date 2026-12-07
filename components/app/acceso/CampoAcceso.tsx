"use client";

import { useId, useState } from "react";
import { CircleAlert, Eye, EyeOff, type LucideIcon } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

/** Clases de los controles de las pantallas de acceso (alto 44 px, borde ≥ 3:1). */
export const claseControl =
  "h-11 rounded-control border-input bg-card px-3.5 text-[15px] shadow-xs placeholder:text-muted-foreground/70 md:text-sm";

/**
 * Campo de las pantallas de acceso: etiqueta, ícono decorativo, mostrar/ocultar contraseña
 * y error asociado (aria-invalid + aria-describedby).
 */
export function CampoAcceso({
  etiqueta,
  error,
  ayuda,
  icono: Icono,
  lateral,
  type,
  className,
  ...props
}: Omit<React.ComponentProps<"input">, "id"> & {
  etiqueta: string;
  error?: string;
  ayuda?: React.ReactNode;
  icono?: LucideIcon;
  /** Enlace o texto alineado a la derecha de la etiqueta. */
  lateral?: React.ReactNode;
}) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const esContrasena = type === "password";
  const describe = [ayuda && `${id}-ayuda`, error && `${id}-error`].filter(Boolean).join(" ") || undefined;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <Label htmlFor={id} className="text-sm font-medium">
          {etiqueta}
          {props.required && (
            <span aria-hidden className="text-rojo">
              *
            </span>
          )}
        </Label>
        {lateral}
      </div>
      <div className="relative">
        {Icono && (
          <Icono
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3.5 size-[18px] -translate-y-1/2 text-muted-foreground"
          />
        )}
        <Input
          {...props}
          id={id}
          type={esContrasena && visible ? "text" : type}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={describe}
          className={cn(claseControl, Icono && "pl-10", esContrasena && "pr-12", className)}
        />
        {esContrasena && (
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            aria-label={visible ? "Ocultar contraseña" : "Mostrar contraseña"}
            aria-pressed={visible}
            className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-control text-muted-foreground hover:text-foreground"
          >
            {visible ? <EyeOff aria-hidden className="size-[18px]" /> : <Eye aria-hidden className="size-[18px]" />}
          </button>
        )}
      </div>
      {ayuda && (
        <p id={`${id}-ayuda`} className="text-xs text-muted-foreground">
          {ayuda}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="flex items-start gap-1.5 text-xs font-medium text-destructive">
          <CircleAlert aria-hidden className="mt-px size-3.5 shrink-0" />
          {error}
        </p>
      )}
    </div>
  );
}
