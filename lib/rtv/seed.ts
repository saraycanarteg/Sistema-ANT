import { sql } from "drizzle-orm";
import { hoy, hoyISO } from "@/lib/contracts";
import { db } from "@/lib/db";
import { atencionesRtv, resultadosRtv } from "./schema";

// Atención RTV sembrada con un turno inexistente para que la conciliación diaria (E9)
// detecte una atención sin turno válido ("puerta trasera" del Caso Jaque).
const TURNO_PUERTA_TRASERA = "turno-inexistente-9999";
const TRAMITE_PUERTA_TRASERA = "tramite-sin-turno-demo";
const RESULTADO_PUERTA_TRASERA = "rtv-res-puerta-trasera";

export async function seed(): Promise<void> {
  const fecha = hoyISO();
  const ahora = hoy();

  await db
    .insert(atencionesRtv)
    .values({
      turnoId: TURNO_PUERTA_TRASERA,
      tramiteId: TRAMITE_PUERTA_TRASERA,
      placa: "PZA-9905",
      sedeId: "quito-norte",
      fecha,
      estado: "rtv_aprobada",
      resultado: "aprobada",
      defectos: [],
      operadorId: "p-rtv1",
      reRevision: false,
      reRevisionesUsadas: 0,
      creadoEn: ahora,
      actualizadoEn: ahora,
    })
    .onConflictDoUpdate({
      target: atencionesRtv.turnoId,
      set: {
        fecha: sql`excluded.fecha`,
        estado: sql`excluded.estado`,
        resultado: sql`excluded.resultado`,
        actualizadoEn: sql`excluded.actualizado_en`,
      },
    });

  await db
    .insert(resultadosRtv)
    .values({
      id: RESULTADO_PUERTA_TRASERA,
      turnoId: TURNO_PUERTA_TRASERA,
      tramiteId: TRAMITE_PUERTA_TRASERA,
      resultado: "aprobada",
      defectos: [],
      operadorId: "p-rtv1",
      reRevision: false,
      en: ahora,
    })
    .onConflictDoNothing();
}
