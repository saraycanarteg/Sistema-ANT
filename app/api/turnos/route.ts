import { ReservarTurno } from "@/lib/contracts";
import { conErrores, ok } from "@/lib/contracts/http";
import { identity } from "@/lib/identity";
import { reservar } from "@/lib/turnos/service";

export const POST = conErrores(async (req) => {
  const sesion = await identity.requireSession(req, ["ciudadano"]);
  const body = await req.json().catch(() => null);
  const input = ReservarTurno.parse(body);
  const turno = await reservar(input, sesion.usuarioId);
  return ok(turno, 201);
});
