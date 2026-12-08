import { sql } from "drizzle-orm";
import { VEHICULOS } from "@/lib/contracts/seed";
import { db } from "@/lib/db";
import { vehiculos } from "./schema";

// Dueño: Pablo. Carga los datos del módulo a partir de lib/contracts/seed.ts.
// Lo ejecuta scripts/db/seed.ts dentro de pnpm db:seed.
export async function seed(): Promise<void> {
  for (const vehiculo of VEHICULOS) {
    await db
      .insert(vehiculos)
      .values({
        placa: vehiculo.placa,
        vin: vehiculo.vin,
        municipioId: vehiculo.municipioId,
        propietarioId: vehiculo.propietarioId,
        representanteCedula: vehiculo.representanteCedula,
        anio: vehiculo.anio,
        exento: vehiculo.exento,
        convenioMunicipioId: vehiculo.convenioMunicipioId,
      })
      .onConflictDoUpdate({
        target: vehiculos.placa,
        set: {
          vin: sql`excluded.vin`,
          municipioId: sql`excluded.municipio_id`,
          propietarioId: sql`excluded.propietario_id`,
          representanteCedula: sql`excluded.representante_cedula`,
          anio: sql`excluded.anio`,
          exento: sql`excluded.exento`,
          convenioMunicipioId: sql`excluded.convenio_municipio_id`,
        },
      });
  }
}
