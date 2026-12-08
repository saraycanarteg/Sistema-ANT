import { eq } from "drizzle-orm";
import { audit } from "@/lib/audit";
import { db } from "@/lib/db";
import { conectar } from "@/lib/servicios";
import { Vehiculo, type PuertoRegistro } from "@/lib/contracts";
import { vehiculos } from "./schema";

function aVehiculo(fila: typeof vehiculos.$inferSelect): Vehiculo {
  return Vehiculo.parse({
    placa: fila.placa,
    vin: fila.vin,
    municipioId: fila.municipioId,
    propietarioId: fila.propietarioId,
    representanteCedula: fila.representanteCedula,
    anio: fila.anio,
    exento: fila.exento,
    convenioMunicipioId: fila.convenioMunicipioId,
  });
}

export async function buscarVehiculoPorVin(vin: string) {
  const [fila] = await db.select().from(vehiculos).where(eq(vehiculos.vin, vin)).limit(1);
  return fila ? aVehiculo(fila) : null;
}

export const registro: PuertoRegistro = conectar("registro", {
  async validarTitularidad(placa, cedula) {
    const [fila] = await db
      .select()
      .from(vehiculos)
      .where(eq(vehiculos.placa, placa))
      .limit(1);

    if (!fila) {
      await audit.emit({ tipo: "registro.titularidad_consultada", actor: cedula, datos: { encontrada: false } });
      return { ok: false, relacion: null };
    }

    const relacion =
      fila.propietarioId === cedula
        ? ("propietario" as const)
        : fila.representanteCedula === cedula
          ? ("representante" as const)
          : null;

    await audit.emit({
      tipo: "registro.titularidad_consultada",
      actor: cedula,
      datos: { encontrada: true, relacion },
      datosPersonales: { placa, cedula },
    });

    return relacion ? { ok: true, relacion } : { ok: false, relacion: null };
  },

  async vehiculo(placa) {
    const [fila] = await db
      .select()
      .from(vehiculos)
      .where(eq(vehiculos.placa, placa))
      .limit(1);
    return fila ? aVehiculo(fila) : null;
  },

  async listarDelDia() {
    return [];
  },
});
