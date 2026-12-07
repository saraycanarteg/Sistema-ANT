import type { Metadata } from "next";
import { Suspense } from "react";
import { Expediente } from "@/components/app/ciudadano/Expediente";
import { Cargando } from "@/components/app/Pagina";

export const metadata: Metadata = { title: "Expediente" };

// El componente lee el id de la ruta (useParams): va dentro de <Suspense> (Cache Components).
export default function Pagina() {
  return (
    <Suspense fallback={<Cargando />}>
      <Expediente />
    </Suspense>
  );
}
