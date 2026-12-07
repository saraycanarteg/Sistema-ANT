import type { PuertoIdentity } from "@/lib/contracts";
import { obtenerSesion } from "./service";

export const identity: PuertoIdentity = {
  requireSession: obtenerSesion,
};
