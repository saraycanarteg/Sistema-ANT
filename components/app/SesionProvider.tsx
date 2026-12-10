"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { api, ErrorApi } from "@/lib/api";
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

  // Renovación mientras se usa: un poco después de la mitad de lo que le queda al token (antes el
  // servidor no renueva). Solo un 401 cierra la sesión local; con identidad caída (503) o sin red
  // se ignora y el token sigue hasta su vencimiento, así el modo degradado no saca a nadie.
  useEffect(() => {
    if (!sesion) return;
    const restante = new Date(sesion.expiraEn).getTime() - Date.now();
    const t = setTimeout(
      () =>
        api.auth
          .renovar()
          .then(setSesion)
          .catch((e: unknown) => {
            if (e instanceof ErrorApi && e.status === 401) setSesion(null);
          }),
      Math.max(restante / 2 + 5_000, 5_000),
    );
    return () => clearTimeout(t);
  }, [sesion]);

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
