import { audit } from "@/lib/audit";
import { ErrorDominio, type Rol } from "@/lib/contracts";
import { conErrores, ipDe, ok } from "@/lib/contracts/http";
import { identity } from "@/lib/identity";
import { registro } from "@/lib/registro";
import { obtenerDocumentoMatricula } from "@/lib/registro/service";

const ROLES_LECTURA_PERSONAL = new Set<Rol>(["ventanilla", "supervisor", "auditor"]);

export const GET = conErrores(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const sesion = await identity.requireSession(req, [
    "ciudadano",
    "ventanilla",
    "supervisor",
    "auditor",
  ]);

  const { id } = await ctx.params;
  const documento = await obtenerDocumentoMatricula(decodeURIComponent(id));
  const esPersonal = sesion.roles.some((rol) => ROLES_LECTURA_PERSONAL.has(rol));

  if (esPersonal) {
    if (!sesion.mfa) {
      throw new ErrorDominio("ACCESO_DENEGADO", "Se requiere autenticación MFA de personal");
    }
  } else {
    const esSolicitante = documento.tramite?.cedulaSolicitante === sesion.cedula;
    const titularidad = esSolicitante
      ? { ok: true }
      : await registro.validarTitularidad(documento.matricula.placa, sesion.cedula);
    if (!titularidad.ok) {
      throw new ErrorDominio("ACCESO_DENEGADO", "No tienes permiso para ver este documento");
    }
  }

  await audit.emit({
    tramiteId: documento.matricula.tramiteId,
    tipo: "registro.documento_consultado",
    actor: sesion.usuarioId,
    datos: { numero: documento.matricula.numero },
    datosPersonales: { placa: documento.matricula.placa, ip: ipDe(req) },
  });

  return ok(documento);
});
