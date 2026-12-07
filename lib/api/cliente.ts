import type { CuerpoError } from "@/lib/contracts";

export const usarMocks = process.env.NEXT_PUBLIC_USE_MOCKS === "true";

export class ErrorApi extends Error {
  constructor(
    public readonly codigo: string,
    mensaje: string,
    public readonly status: number,
  ) {
    super(mensaje);
  }
}

// Cliente único del frontend: toda respuesta de error trae { error: { codigo, mensaje } }.
export async function api<T>(ruta: string, init?: RequestInit): Promise<T> {
  const res = await fetch(ruta, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  const cuerpo = await res.json().catch(() => null);
  if (!res.ok) {
    const error = (cuerpo as CuerpoError | null)?.error;
    throw new ErrorApi(error?.codigo ?? "ERROR_INTERNO", error?.mensaje ?? "Error inesperado", res.status);
  }
  return cuerpo as T;
}
