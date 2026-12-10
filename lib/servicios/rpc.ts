import { createHash, timingSafeEqual } from "node:crypto";

// Formato de las llamadas internas entre servicios: POST /interno/<módulo>/<método> con
// { args } y la cabecera del token compartido. Responde { valor } o { error: { codigo, mensaje } }.

export const CABECERA_TOKEN = "x-servicio-token";

// Un token corto o vacío se adivina: por debajo de este largo las llamadas internas se rechazan.
export const LARGO_MINIMO_TOKEN = 32;

export const tokenServicio = () => process.env.SERVICIO_TOKEN ?? "";

const huella = (s: string) => createHash("sha256").update(s).digest();

export function tokenValido(req: Request): boolean {
  const esperado = tokenServicio();
  if (esperado.length < LARGO_MINIMO_TOKEN) return false;
  return timingSafeEqual(huella(req.headers.get(CABECERA_TOKEN) ?? ""), huella(esperado));
}

// Un Request no viaja como JSON: de identity.requireSession(req) solo importan la cookie
// y la IP de origen, así que se mandan esas dos cabeceras y del otro lado se rearma.
const PETICION = "__peticion";
const CABECERAS_PETICION = ["cookie", "x-forwarded-for"];

export function serializar(v: unknown): unknown {
  if (!(v instanceof Request)) return v;
  const cabeceras: Record<string, string> = {};
  for (const nombre of CABECERAS_PETICION) {
    const valor = v.headers.get(nombre);
    if (valor) cabeceras[nombre] = valor;
  }
  return { [PETICION]: cabeceras };
}

// La URL solo cumple el requisito de Request: nunca se pide (.invalid no resuelve).
export function deserializar(v: unknown): unknown {
  if (!v || typeof v !== "object" || !(PETICION in v)) return v;
  return new Request("https://interno.invalid/", { headers: (v as Record<string, Record<string, string>>)[PETICION] });
}
