import type { PuertoIdentity } from "@/lib/contracts";
import { conectar } from "@/lib/servicios";
import { sesionPorToken } from "./respaldo";
import { obtenerSesion } from "./service";

// Con servicios separados, si identidad no responde se valida solo el JWT (respaldo.ts).
export const identity: PuertoIdentity = conectar(
  "identity",
  { requireSession: obtenerSesion },
  { timeoutMs: 2000, siNoResponde: { requireSession: sesionPorToken } },
);
