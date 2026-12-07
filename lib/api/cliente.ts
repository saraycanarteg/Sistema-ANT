import { CODIGOS, type CodigoError, type CuerpoError } from "@/lib/contracts";

export const usarMocks = process.env.NEXT_PUBLIC_USE_MOCKS === "true";

export class ErrorApi extends Error {
  constructor(
    public readonly codigo: CodigoError,
    mensaje: string,
    public readonly status: number = CODIGOS[codigo],
  ) {
    super(mensaje);
  }
}

export const aErrorApi = (e: unknown) =>
  e instanceof ErrorApi ? e : new ErrorApi("ERROR_INTERNO", "No pudimos conectar con el servidor");

// Cliente único del frontend: toda respuesta de error trae { error: { codigo, mensaje } }.
// Con NEXT_PUBLIC_USE_MOCKS=true responde lib/mocks con las mismas formas, sin backend.
export async function pedir<T>(metodo: "GET" | "POST", ruta: string, cuerpo?: unknown): Promise<T> {
  if (usarMocks) {
    const { mockApi } = await import("@/lib/mocks");
    return (await mockApi(metodo, ruta, cuerpo)) as T;
  }
  const res = await fetch(ruta, {
    method: metodo,
    headers: cuerpo === undefined ? undefined : { "Content-Type": "application/json" },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  const datos = await res.json().catch(() => null);
  if (!res.ok) {
    const error = (datos as CuerpoError | null)?.error;
    throw new ErrorApi(error?.codigo ?? "ERROR_INTERNO", error?.mensaje ?? "Error inesperado", res.status);
  }
  return datos as T;
}
