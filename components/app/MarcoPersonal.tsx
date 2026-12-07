"use client";

import { usePathname } from "next/navigation";
import { AppShell } from "./AppShell";

/** /staff/ingresar va sin menú; el resto del panel del personal, dentro del AppShell. */
export function MarcoPersonal({ children }: { children: React.ReactNode }) {
  const ruta = usePathname();
  if (ruta === "/staff/ingresar") return children;
  return <AppShell area="personal">{children}</AppShell>;
}
