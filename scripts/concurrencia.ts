import { and, eq, sql } from "drizzle-orm";
import { hoyISO, SEDES } from "@/lib/contracts";
import { db, sql as cliente } from "@/lib/db";
import { slots } from "@/lib/turnos/schema";

const CAPACIDAD = 5;
const INTENTOS = 25;
const ID = `concurrencia:${hoyISO()}`;

async function main() {
  const sede = SEDES[0];

  await db
    .insert(slots)
    .values({
      id: ID,
      sedeId: sede.id,
      servicio: "rtv",
      fecha: hoyISO(),
      hora: "00:00",
      capacidad: CAPACIDAD,
      ocupados: 0,
    })
    .onConflictDoUpdate({
      target: slots.id,
      set: { ocupados: 0, capacidad: CAPACIDAD },
    });

  const resultados = await Promise.all(
    Array.from({ length: INTENTOS }, () =>
      db
        .update(slots)
        .set({ ocupados: sql`${slots.ocupados} + 1` })
        .where(and(eq(slots.id, ID), sql`${slots.ocupados} < ${slots.capacidad}`))
        .returning({ ocupados: slots.ocupados }),
    ),
  );

  const exitos = resultados.filter((filas) => filas.length > 0).length;
  const [fila] = await db.select().from(slots).where(eq(slots.id, ID));

  console.log(
    `intentos=${INTENTOS} aceptados=${exitos} capacidad=${CAPACIDAD} ocupados=${fila?.ocupados ?? "?"}`,
  );

  await db.delete(slots).where(eq(slots.id, ID));

  if (exitos !== CAPACIDAD || fila?.ocupados !== CAPACIDAD) {
    console.error("FALLO: se aceptaron más reservas que cupos disponibles");
    process.exitCode = 1;
    return;
  }

  console.log("OK: la reserva de cupos es atómica bajo concurrencia");
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => cliente.end());
