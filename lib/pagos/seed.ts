
import { db } from "@/lib/db";
import { VEHICULOS } from "@/lib/contracts/seed";
import { FUENTES, obligacionesDemo } from "@/lib/externos/fixtures";
import { fuentes, obligaciones } from "./schema";

export async function seed(): Promise<void> {
  await db
    .insert(fuentes)
    .values(
      FUENTES.map((fuente) => ({
        fuente,
        caida: false,
        latenciaMs: 100,
      }))
    )
    .onConflictDoNothing();

  await db
    .insert(obligaciones)
    .values(
      VEHICULOS.map((v) => ({
        placa: v.placa,
        items: obligacionesDemo(v),
      }))
    )
    .onConflictDoNothing();
}
