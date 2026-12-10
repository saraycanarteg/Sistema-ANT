import type { Metadata } from "next";
import { FormularioCambioClave } from "@/components/app/acceso/FormularioCambioClave";
import { FormularioIngreso } from "@/components/app/acceso/FormularioIngreso";
import { MarcoAcceso } from "@/components/app/acceso/MarcoAcceso";

export const metadata: Metadata = { title: "Ingreso del personal" };

// proxy.ts manda aquí con ?cambiar-clave=1 a quien todavía tiene la clave sembrada.
export default async function IngresoPersonal({
  searchParams,
}: {
  searchParams: Promise<{ [clave: string]: string | string[] | undefined }>;
}) {
  const cambiarClave = (await searchParams)["cambiar-clave"] === "1";
  return (
    <MarcoAcceso variante="personal">
      {cambiarClave ? <FormularioCambioClave /> : <FormularioIngreso variante="personal" />}
    </MarcoAcceso>
  );
}
