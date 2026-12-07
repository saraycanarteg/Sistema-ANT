import type { Metadata } from "next";
import { NuevoTramite } from "@/components/app/ciudadano/NuevoTramite";

export const metadata: Metadata = { title: "Nuevo trámite" };

export default function Pagina() {
  return <NuevoTramite />;
}
