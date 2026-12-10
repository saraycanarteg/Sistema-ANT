import { antifraude } from "@/lib/antifraude";
import { audit } from "@/lib/audit";
import { ErrorDominio, Placa } from "@/lib/contracts";
import { conErrores, ipDe, ok } from "@/lib/contracts/http";
import { identity } from "@/lib/identity";
import { historicoPorPlaca } from "@/lib/registro/service";

export const GET = conErrores(async (req: Request, ctx: { params: Promise<{ placa: string }> }) => {
  const sesion = await identity.requireSession(req, ["ventanilla", "supervisor", "auditor"]);
  if (!sesion.mfa) {
    throw new ErrorDominio("ACCESO_DENEGADO", "La consulta histórica requiere autenticación MFA");
  }

  const { placa } = await ctx.params;
  const placaNormalizada = Placa.parse(decodeURIComponent(placa).trim().toUpperCase());
  const ip = ipDe(req);

  const evalAnti = await antifraude.evaluar({
    accion: "consulta_historica",
    ip,
    cedula: sesion.cedula || undefined,
  });
  if (!evalAnti.permitido) {
    throw new ErrorDominio(
      "LIMITE_TASA_EXCEDIDO",
      "Demasiadas consultas históricas en poco tiempo. Intenta nuevamente más tarde.",
    );
  }

  try {
    const items = await historicoPorPlaca(placaNormalizada);
    await audit.emit({
      tipo: "registro.historico_consultado",
      actor: sesion.usuarioId,
      datos: { encontrada: true, total: items.length },
      datosPersonales: { placa: placaNormalizada, ip },
    });
    return ok({ items });
  } catch (error) {
    if (error instanceof ErrorDominio && error.codigo === "RECURSO_NO_ENCONTRADO") {
      await audit.emit({
        tipo: "registro.historico_consultado",
        actor: sesion.usuarioId,
        datos: { encontrada: false, total: 0 },
        datosPersonales: { placa: placaNormalizada, ip },
      });
    }
    throw error;
  }
});
