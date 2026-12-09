import type { Metadata } from "next";
import { FormularioIngreso } from "@/components/app/acceso/FormularioIngreso";
import { MarcoAcceso } from "@/components/app/acceso/MarcoAcceso";

export const metadata: Metadata = { title: "Ingreso del personal" };

export default function IngresoPersonal() {
  return (
    <MarcoAcceso variante="personal">
      <FormularioIngreso variante="personal" />
    </MarcoAcceso>
  );
}
