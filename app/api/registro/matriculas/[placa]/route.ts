import { audit } from "@/lib/audit";
import { ErrorDominio, Placa, type Rol } from "@/lib/contracts";
import { conErrores, ipDe, ok } from "@/lib/contracts/http";
import { identity } from "@/lib/identity";
import { registro } from "@/lib/registro";
import { obtenerMatriculaVigente } from "@/lib/registro/service";

const ROLES_LECTURA_PERSONAL = new Set<Rol>(["ventanilla", "supervisor", "auditor"]);

export const GET = conErrores(async (req: Request, ctx: { params: Promise<{ placa: string }> }) => {
  const sesion = await identity.requireSession(req, [
    "ciudadano",
    "ventanilla",
    "supervisor",
    "auditor",
  ]);

  const { placa } = await ctx.params;
  const placaNormalizada = Placa.parse(decodeURIComponent(placa).trim().toUpperCase());
  const esPersonal = sesion.roles.some((rol) => ROLES_LECTURA_PERSONAL.has(rol));

  if (esPersonal) {
    if (!sesion.mfa) {
      throw new ErrorDominio("ACCESO_DENEGADO", "Se requiere autenticación MFA de personal");
    }
  } else {
    const titularidad = await registro.validarTitularidad(placaNormalizada, sesion.cedula);
    if (!titularidad.ok) {
      throw new ErrorDominio(
        "NO_TITULAR",
        "No figuras como propietario ni representante de este vehículo",
      );
    }
  }

  const matricula = await obtenerMatriculaVigente(placaNormalizada);
  await audit.emit({
    tramiteId: matricula.tramiteId,
    tipo: "registro.matricula_consultada",
    actor: sesion.usuarioId,
    datos: { numero: matricula.numero },
    datosPersonales: { placa: placaNormalizada, ip: ipDe(req) },
  });

  return ok(matricula);
});
