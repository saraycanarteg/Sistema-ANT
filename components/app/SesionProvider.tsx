"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import type { Rol, Sesion } from "@/lib/contracts";

interface SesionContexto {
  sesion: Sesion | null;
  cargando: boolean;
  establecer(s: Sesion): void;
  salir(): Promise<void>;
  tieneRol(...roles: Rol[]): boolean;
}

const Ctx = createContext<SesionContexto | null>(null);

/** Pantalla de inicio de cada rol. */
export const INICIO_POR_ROL: Record<Rol, string> = {
  ciudadano: "/tramites",
  rtv: "/staff/rtv",
  ventanilla: "/staff/ventanilla",
  supervisor: "/staff",
  auditor: "/staff/auditoria",
};

export const ROL_ETIQUETA: Record<Rol, string> = {
  ciudadano: "Ciudadano",
  rtv: "Operador de RTV",
  ventanilla: "Ventanilla",
  supervisor: "Supervisor",
  auditor: "Auditor",
};

export const inicioDe = (s: Sesion) => INICIO_POR_ROL[s.roles[0] ?? "ciudadano"];

/** Sesión compartida por toda la app (AuthProvider del prototipo del hackathon). */
export function SesionProvider({ children }: { children: React.ReactNode }) {
  const [sesion, setSesion] = useState<Sesion | null>(null);
  const [cargando, setCargando] = useState(true);
  const router = useRouter();

  useEffect(() => {
    api.auth
      .yo()
      .then(setSesion)
      .catch(() => setSesion(null))
      .finally(() => setCargando(false));
  }, []);

  const salir = useCallback(async () => {
    const eraPersonal = Boolean(sesion && !sesion.roles.includes("ciudadano"));
    await api.auth.salir().catch(() => undefined);
    setSesion(null);
    router.replace(eraPersonal ? "/staff/ingresar" : "/ingresar");
  }, [router, sesion]);

  const valor = useMemo<SesionContexto>(
    () => ({
      sesion,
      cargando,
      establecer: setSesion,
      salir,
      tieneRol: (...roles) => Boolean(sesion?.roles.some((r) => roles.includes(r))),
    }),
    [sesion, cargando, salir],
  );

  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>;
}

export function useSesion(): SesionContexto {
  const c = useContext(Ctx);
  if (!c) throw new Error("useSesion debe usarse dentro de <SesionProvider>");
  return c;
}
