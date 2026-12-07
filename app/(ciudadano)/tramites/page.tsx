import type { Metadata } from "next";
import { MisTramites } from "@/components/app/ciudadano/MisTramites";

export const metadata: Metadata = { title: "Mis trámites" };

export default function Pagina() {
  return <MisTramites />;
}
