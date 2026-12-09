"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { aErrorApi, type ErrorApi } from "./cliente";

/**
 * Carga datos asíncronos con estados de carga y error explícitos (heurística 1 de Nielsen).
 * `clave` vuelve a cargar cuando cambia (p. ej. el id de la ruta o un filtro serializado).
 * Igual que useCarga del prototipo del hackathon, con el error tipado de lib/api.
 */
export function useCarga<T>(cargar: () => Promise<T>, clave = "") {
  const [datos, setDatos] = useState<T | null>(null);
  const [error, setError] = useState<ErrorApi | null>(null);
  const [cargando, setCargando] = useState(true);
  const ultimaCarga = useRef(cargar);

  useEffect(() => {
    ultimaCarga.current = cargar;
  });

  const recargar = useCallback(async () => {
    setCargando(true);
    setError(null);
    try {
      setDatos(await ultimaCarga.current());
    } catch (e) {
      setError(aErrorApi(e));
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    recargar();
  }, [recargar, clave]);

  return { datos, setDatos, error, cargando, recargar };
}

export const mensajeDeError = (e: unknown) => aErrorApi(e).message;
