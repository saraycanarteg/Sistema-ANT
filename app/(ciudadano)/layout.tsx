import { Suspense } from "react";
import { AppShell } from "@/components/app/AppShell";
import { Cargando } from "@/components/app/Pagina";

/**
 * Pantallas del ciudadano con sesión: menú lateral y guarda de sesión.
 * AppShell lee la ruta (usePathname), por eso va dentro de <Suspense> (Cache Components).
 */
export default function LayoutCiudadano({ children }: LayoutProps<"/">) {
  return (
    <Suspense fallback={<Cargando texto="Cargando…" />}>
      <AppShell area="ciudadano">{children}</AppShell>
    </Suspense>
  );
}
