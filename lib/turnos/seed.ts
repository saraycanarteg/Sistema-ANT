import { and, eq, sql } from "drizzle-orm";
import { fechaISO, hoy, SEDES } from "@/lib/contracts";
import { db } from "@/lib/db";
import { asegurarSlots } from "./service";
import { slots } from "./schema";

const DIAS_HABILES = 10;
const MAX_DIAS_CALENDARIO = 40;

export async function seed(): Promise<void> {
  const base = hoy();
  base.setHours(0, 0, 0, 0);

  for (const sede of SEDES) {
    let abiertos = 0;
    for (let offset = 0; offset < MAX_DIAS_CALENDARIO && abiertos < DIAS_HABILES; offset++) {
      const dia = new Date(base);
      dia.setDate(dia.getDate() + offset);
      const fecha = fechaISO(dia);

      let franjas = 0;
      for (const servicio of sede.servicios) {
        const filas = await asegurarSlots(sede, fecha, servicio);
        franjas = Math.max(franjas, filas.length);
      }
      if (franjas > 0) abiertos++;
    }
  }

  const hoyFecha = fechaISO(base);
  await db
    .update(slots)
    .set({
      ocupados: sql`greatest(${slots.capacidad} - 1, 0)`,
    })
    .where(and(eq(slots.sedeId, "quito-norte"), eq(slots.fecha, hoyFecha)));
}
