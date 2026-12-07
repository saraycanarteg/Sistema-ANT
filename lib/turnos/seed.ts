import { fechaISO, hoy, SEDES } from "@/lib/contracts";
import { asegurarSlots } from "./service";

const DIAS_SEMBRADOS = 21;

export async function seed(): Promise<void> {
  const base = hoy();
  base.setHours(0, 0, 0, 0);

  for (let offset = 0; offset < DIAS_SEMBRADOS; offset++) {
    const dia = new Date(base);
    dia.setDate(dia.getDate() + offset);
    const fecha = fechaISO(dia);

    for (const sede of SEDES) {
      for (const servicio of sede.servicios) {
        await asegurarSlots(sede, fecha, servicio);
      }
    }
  }
}
