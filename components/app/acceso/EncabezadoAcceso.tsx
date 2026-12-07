/** Encabezado de las pantallas de acceso: etiqueta con punto, título y descripción. */
export function EncabezadoAcceso({
  etiqueta,
  titulo,
  descripcion,
}: {
  etiqueta?: React.ReactNode;
  titulo: React.ReactNode;
  descripcion?: React.ReactNode;
}) {
  return (
    <div className="mb-7 space-y-2">
      {etiqueta && (
        <p className="mb-4 flex items-center gap-2 text-xs font-semibold tracking-wider text-azul-oscuro uppercase">
          <span aria-hidden className="size-2 animate-pulse rounded-full bg-azul" />
          {etiqueta}
        </p>
      )}
      <h1 className="text-[26px] leading-tight font-bold tracking-tight text-balance">{titulo}</h1>
      {descripcion && <p className="text-sm leading-relaxed text-pretty text-muted-foreground">{descripcion}</p>}
    </div>
  );
}
