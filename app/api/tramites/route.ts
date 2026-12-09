import { CrearTramite, ErrorDominio } from "@/lib/contracts";
import { conErrores, ok } from "@/lib/contracts/http";
import { identity } from "@/lib/identity";
import { buscarVehiculoPorVin, registro } from "@/lib/registro";
import { fijarMunicipioTramite, tramites } from "@/lib/tramites";

export const POST = conErrores(async (req) => {
  const sesion = await identity.requireSession(req, ["ciudadano"]);
  const body = await req.json().catch(() => null);
  const input = CrearTramite.parse(body);

  const vehiculo = input.placa
    ? await registro.vehiculo(input.placa)
    : input.vin
      ? await buscarVehiculoPorVin(input.vin)
      : null;

  if (!vehiculo) {
    throw new ErrorDominio("RECURSO_NO_ENCONTRADO", "No encontramos ese vehículo en el registro");
  }

  const titularidad = await registro.validarTitularidad(vehiculo.placa, sesion.cedula);
  if (!titularidad.ok) {
    throw new ErrorDominio("NO_TITULAR", "No figuras como propietario ni representante de este vehículo");
  }

  const creado = await tramites.crear({
    placa: vehiculo.placa,
    tipo: input.tipo,
    cedulaSolicitante: sesion.cedula,
  });

  return ok((await fijarMunicipioTramite(creado.id, vehiculo.municipioId)) ?? creado, 201);
});
