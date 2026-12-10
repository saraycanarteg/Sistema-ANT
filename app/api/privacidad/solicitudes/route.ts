import { antifraude } from "@/lib/antifraude";
import { ErrorDominio, SolicitudDerechos } from "@/lib/contracts";
import { conErrores, ipDe, ok } from "@/lib/contracts/http";
import { identity } from "@/lib/identity";
import { listarSolicitudes, registrarSolicitud } from "@/lib/privacidad";

// PÚBLICA (proxy.ts la deja pasar): el ciudadano registra su solicitud de derechos.
// Solo responde { id, venceEn }: nunca devuelve datos ni borra nada al instante.
export const POST = conErrores(async (req) => {
  const cuerpo = SolicitudDerechos.parse(await req.json().catch(() => null));
  // Formulario público: mismo límite que el resto de acciones vigiladas (plan P1.3).
  const evaluacion = await antifraude.evaluar({ accion: "solicitud_privacidad", ip: ipDe(req), cedula: cuerpo.cedula });
  if (!evaluacion.permitido) {
    throw new ErrorDominio("LIMITE_TASA_EXCEDIDO", "Demasiadas solicitudes. Intenta nuevamente más tarde.");
  }
  return ok(await registrarSolicitud(cuerpo), 201);
});

// Solo auditor: solicitudes con su plazo, el contacto descifrado y qué datos guardamos.
export const GET = conErrores(async (req) => {
  const sesion = await identity.requireSession(req, ["auditor"]);
  return ok(await listarSolicitudes(sesion.usuarioId));
});
