import type { Metadata } from "next";
import { Suspense } from "react";
import { ReservaTurno } from "@/components/app/ciudadano/ReservaTurno";
import { Cargando } from "@/components/app/Pagina";

export const metadata: Metadata = { title: "Reservar turno" };

// El componente lee el id de la ruta (useParams): va dentro de <Suspense> (Cache Components).
export default function Pagina() {
  return (
    <Suspense fallback={<Cargando />}>
      <ReservaTurno />
    </Suspense>
  );
}
