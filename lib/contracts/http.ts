import { connection } from "next/server";
import { ZodError } from "zod";
import { apiError, ErrorDominio } from "./errores";

// Código de PostgreSQL cuando el rol de la app no tiene el permiso (scripts/db/roles.ts).
const PERMISO_DENEGADO_BD = "42501";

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
      // La base negó la operación (sin DDL, bitácora de solo inserción): es un acceso denegado.
      // Drizzle envuelve el error del driver: el código de Postgres llega en "cause".
      const origen = ((e as { cause?: unknown })?.cause ?? e) as { code?: unknown; message?: string };
      if (origen?.code === PERMISO_DENEGADO_BD) {
        console.error(`base de datos: ${origen.message}`);
        return apiError("ACCESO_DENEGADO", "La base de datos no permite esta operación");
      }
      console.error(e);
      return apiError("ERROR_INTERNO", "Error inesperado");
    }
  };
}

export const ok = (data: unknown, status = 200) => Response.json(data, { status });

// En la demo todo sale de localhost: el script de pruebas envía x-forwarded-for.
export const ipDe = (req: Request) =>
  req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "127.0.0.1";
