import type { Metadata } from "next";
import { TableroPublico } from "@/components/app/publico/TableroPublico";

export const metadata: Metadata = { title: "Resumen del día" };

// Dueña: Saray. Resumen del supervisor; cada panel vive en app/staff/<módulo>/.
export default function ResumenPersonal() {
  return <TableroPublico titulo="Resumen del día" />;
}
