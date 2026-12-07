import { conErrores, ok } from "@/lib/contracts/http";
import { tablero } from "@/lib/turnos/service";

export const GET = conErrores(async () => {
  return ok(await tablero());
});
