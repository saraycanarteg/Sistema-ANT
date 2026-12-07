import { CircleCheck, CircleX, Info, TriangleAlert } from "lucide-react";
import type { TonoEstado } from "@/components/app/estados";

const ESTILO: Record<TonoEstado, { caja: string; icono: React.ReactNode }> = {
  info: { caja: "bg-azul-claro text-azul-oscuro", icono: <Info /> },
  exito: { caja: "bg-verde-claro text-verde", icono: <CircleCheck /> },
  aviso: { caja: "bg-amarillo-claro text-ambar-texto", icono: <TriangleAlert /> },
  error: { caja: "bg-rojo-claro text-rojo", icono: <CircleX /> },
  neutro: { caja: "bg-superficie text-texto-suave", icono: <Info /> },
};

/** Mensaje en contexto. Los errores se anuncian a lectores de pantalla (role="alert"). */
export function Aviso({
  tono = "info",
  titulo,
  children,
  accion,
  icono,
}: {
  tono?: TonoEstado;
  titulo?: string;
  children?: React.ReactNode;
  accion?: React.ReactNode;
  icono?: React.ReactNode;
}) {
  const e = ESTILO[tono];
  return (
    <div role={tono === "error" ? "alert" : "status"} className={`flex gap-3 rounded-lg px-4 py-3 ${e.caja}`}>
      <span aria-hidden className="mt-0.5 shrink-0 [&_svg]:size-4">
        {icono ?? e.icono}
      </span>
      <div className="flex-1 text-texto">
        {titulo && <p className="font-medium">{titulo}</p>}
        {children && <div className={titulo ? "mt-0.5 text-texto-suave" : ""}>{children}</div>}
        {accion && <div className="mt-3">{accion}</div>}
      </div>
    </div>
  );
}
