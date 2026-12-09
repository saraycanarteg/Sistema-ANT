import type { Metadata } from "next";
import { Suspense } from "react";
import { Pago } from "@/components/app/ciudadano/Pago";
import { Cargando } from "@/components/app/Pagina";

export const metadata: Metadata = { title: "Pago" };

// El componente lee el id de la ruta (useParams): va dentro de <Suspense> (Cache Components).
export default function Pagina() {
  return (
    <Suspense fallback={<Cargando />}>
      <Pago />
    </Suspense>
  );
}
