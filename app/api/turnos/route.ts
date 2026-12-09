import { ReservarTurno } from "@/lib/contracts";
import { conErrores, ipDe, ok } from "@/lib/contracts/http";
import { identity } from "@/lib/identity";
import { autorizarTramite, reservar } from "@/lib/turnos/service";

export const POST = conErrores(async (req) => {
  const sesion = await identity.requireSession(req, ["ciudadano"]);
  const body = await req.json().catch(() => null);
  const input = ReservarTurno.parse(body);
  await autorizarTramite(input.tramiteId, sesion.cedula);
  const turno = await reservar(input, sesion.usuarioId, {
    ip: ipDe(req),
    deviceId: req.headers.get("x-device-id") ?? undefined,
    cedula: sesion.cedula,
  });
  return ok(turno, 201);
});
