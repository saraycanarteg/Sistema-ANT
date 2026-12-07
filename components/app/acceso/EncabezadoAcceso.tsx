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
    <div className="mb-6 flex animate-in flex-col gap-2 duration-500 fade-in slide-in-from-bottom-2">
      {etiqueta && (
        <p className="mb-2 inline-flex w-fit items-center gap-2 rounded border border-borde bg-white px-2 py-1">
          <span aria-hidden className="size-1.5 rounded-full bg-rojo" />
          <span className="rotulo">{etiqueta}</span>
        </p>
      )}
      <h1 className="font-heading text-[28px] leading-tight text-balance">{titulo}</h1>
      {descripcion && <p className="text-[15px] leading-relaxed text-pretty text-texto-suave">{descripcion}</p>}
    </div>
  );
}
