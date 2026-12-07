import { Suspense } from "react";
import { MarcoPersonal } from "@/components/app/MarcoPersonal";
import { Cargando } from "@/components/app/Pagina";

// Dueña: Saray. Cada dueño monta su panel en app/staff/<módulo>/; el menú está en
// components/app/navegacion.ts. Usa EncabezadoPagina, Tarjeta, Insignia y Aviso de components/app.
export default function LayoutPersonal({ children }: LayoutProps<"/staff">) {
  return (
    <Suspense fallback={<Cargando texto="Cargando…" />}>
      <MarcoPersonal>{children}</MarcoPersonal>
    </Suspense>
  );
}
