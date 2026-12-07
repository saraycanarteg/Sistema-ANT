import type { Metadata } from "next";
import { FormularioIngreso } from "@/components/app/acceso/FormularioIngreso";
import { MarcoAcceso } from "@/components/app/acceso/MarcoAcceso";

export const metadata: Metadata = { title: "Ingresar" };

export default function Ingresar() {
  return (
    <MarcoAcceso variante="ciudadano">
      <FormularioIngreso variante="ciudadano" />
    </MarcoAcceso>
  );
}
