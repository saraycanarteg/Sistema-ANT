import { desc, eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { ErrorDominio, hoy, type Alerta } from "@/lib/contracts";
import { audit } from "@/lib/audit";
import { alertas } from "@/lib/audit/schema";
import { fallosAntifraude } from "./motor";

// Consulta y revisión humana de alertas. Lo usan las rutas de /api/auditoria/alertas.

const aAlerta = (f: typeof alertas.$inferSelect): Alerta => ({
  id: f.id,
  regla: f.regla,
  accion: f.accion,
  detalle: f.detalle,
  en: f.en,
  revisada: f.revisada,
});

export async function listarAlertas(revisada?: boolean) {
  const consulta = db.select().from(alertas);
  const filas = await (revisada === undefined ? consulta : consulta.where(eq(alertas.revisada, revisada)))
    .orderBy(desc(alertas.enMs))
    .limit(200);
  return { alertas: filas.map(aAlerta), fallosAntifraude: fallosAntifraude.total };
}

// Una persona revisa la alerta y queda constancia en la bitácora.
export async function revisarAlerta(id: string, revisorId: string): Promise<Alerta> {
  const [fila] = await db
    .update(alertas)
    .set({ revisada: true, revisadaPor: revisorId, revisadaEn: hoy().toISOString() })
    .where(eq(alertas.id, id))
    .returning();
  if (!fila) throw new ErrorDominio("RECURSO_NO_ENCONTRADO", "Alerta no encontrada");
  await audit.emit({
    tipo: "antifraude.alerta_revisada",
    actor: revisorId,
    datos: { alertaId: id, regla: fila.regla, accion: fila.accion },
  });
  return aAlerta(fila);
}
