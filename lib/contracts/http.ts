import { isIP } from "node:net";
import { connection } from "next/server";
import { ZodError } from "zod";
import { apiError, ErrorDominio } from "./errores";

// Envuelve un Route Handler: nunca se prerenderiza (no toca la base en el build)
// y convierte ErrorDominio y ZodError en { error: { codigo, mensaje } }.
export function conErrores<C>(handler: (req: Request, ctx: C) => Promise<Response>) {
  return async (req: Request, ctx: C) => {
    await connection();
    try {
      return await handler(req, ctx);
    } catch (e) {
      if (e instanceof ErrorDominio) return apiError(e.codigo, e.message);
      if (e instanceof ZodError) {
        return apiError("VALIDACION_INVALIDA", e.issues.map((i) => i.message).join("; "));
      }
      console.error("Error interno en Route Handler", {
        tipo: e instanceof Error ? e.name : typeof e,
      });
      return apiError("ERROR_INTERNO", "Error inesperado");
    }
  };
}

export const ok = (data: unknown, status = 200) => Response.json(data, { status });

// Solo usa X-Forwarded-For tras configurar un proxy que sobrescribe ese encabezado.
export function ipDe(req: Request): string {
  if (process.env.TRUSTED_PROXY !== "1") return "127.0.0.1";
  const candidato = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return candidato && isIP(candidato) ? candidato : "127.0.0.1";
}
