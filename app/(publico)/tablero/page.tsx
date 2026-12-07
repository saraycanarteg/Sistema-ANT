import type { Metadata } from "next";
import { PaginaPublica } from "@/components/app/publico/PaginaPublica";
import { TableroPublico } from "@/components/app/publico/TableroPublico";

export const metadata: Metadata = { title: "Disponibilidad" };

export default function PaginaTablero() {
  return (
    <PaginaPublica>
      <TableroPublico />
    </PaginaPublica>
  );
}
