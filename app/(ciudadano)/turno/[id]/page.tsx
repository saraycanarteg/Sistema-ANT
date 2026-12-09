import type { Metadata } from "next";
import { Suspense } from "react";
import { DetalleTurno } from "@/components/app/ciudadano/DetalleTurno";
import { Cargando } from "@/components/app/Pagina";

export const metadata: Metadata = { title: "Mi turno" };

// El componente lee el id de la ruta (useParams): va dentro de <Suspense> (Cache Components).
export default function Pagina() {
  return (
    <Suspense fallback={<Cargando />}>
      <DetalleTurno />
    </Suspense>
  );
}
