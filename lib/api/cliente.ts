import { CODIGOS, type CodigoError, type CuerpoError, type Sesion } from "@/lib/contracts";

// NEXT_PUBLIC_USE_MOCKS: "true" simula todo, "false" usa solo la API real y una lista
// ("tramites,pagos") simula solo esos módulos mientras su backend no llega a main.
const MOCKS = (process.env.NEXT_PUBLIC_USE_MOCKS ?? "false").split(",").map((m) => m.trim());
const todoSimulado = MOCKS.includes("true");

/** Hay al menos un módulo respondiendo desde lib/mocks. */
export const usarMocks = todoSimulado || MOCKS.some((m) => m !== "" && m !== "false");

/** Módulo de una ruta de la API: /api/tramites/mis → tramites. */
const moduloDe = (ruta: string) => ruta.split(/[/?]/)[2] ?? "";
const simulado = (ruta: string) => todoSimulado || MOCKS.includes(moduloDe(ruta));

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

// Con la sesión real y módulos simulados, los mocks necesitan saber quién ingresó.
async function reflejarSesion(ruta: string, datos: unknown, fallo = false) {
  if (todoSimulado || !usarMocks || moduloDe(ruta) !== "auth") return;
  const { fijarSesionMock } = await import("@/lib/mocks");
  if (fallo || ruta.endsWith("/logout")) fijarSesionMock(null);
  else if (ruta.endsWith("/verify") || ruta.endsWith("/me")) fijarSesionMock(datos as Sesion);
}

// Cliente único del frontend: toda respuesta de error trae { error: { codigo, mensaje } }.
// Las rutas simuladas responden desde lib/mocks con las mismas formas, sin backend.
export async function pedir<T>(metodo: "GET" | "POST" | "PATCH", ruta: string, cuerpo?: unknown): Promise<T> {
  if (simulado(ruta)) {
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
    if (res.status === 401) await reflejarSesion(ruta, null, true);
    const error = (datos as CuerpoError | null)?.error;
    throw new ErrorApi(error?.codigo ?? "ERROR_INTERNO", error?.mensaje ?? "Error inesperado", res.status);
  }
  await reflejarSesion(ruta, datos);
  return datos as T;
}
