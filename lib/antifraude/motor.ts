import { randomUUID } from "node:crypto";
import { and, count, desc, eq, gt, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { hoy, type AccionVigilada } from "@/lib/contracts";
import { audit } from "@/lib/audit";
import { refDe } from "@/lib/audit/claves";
import { alertas, intentos } from "@/lib/audit/schema";
import { NOMBRE_ACCION, REGLAS, type Dimension } from "./reglas";

interface Entrada {
  accion: AccionVigilada;
  ip: string;
  deviceId?: string;
  cedula?: string;
}

// Fallos del propio antifraude (p. ej. base caída). En memoria del proceso.
const g = globalThis as unknown as { __antifraudeFallidos?: { total: number } };
export const fallosAntifraude = (g.__antifraudeFallidos ??= { total: 0 });

const columna = {
  ip: intentos.ipRef,
  dispositivo: intentos.dispositivoRef,
  cedula: intentos.cedulaRef,
} as const;

export async function evaluarIntento(i: Entrada): Promise<{ permitido: boolean; alertaId?: string }> {
  try {
    const ahora = hoy();
    const enMs = ahora.getTime();
    // Solo referencias HMAC: se cuenta "la misma IP" sin guardar la IP.
    const refs: Record<Dimension, string | null> = {
      ip: refDe("ip", i.ip),
      dispositivo: i.deviceId ? refDe("dispositivo", i.deviceId) : null,
      cedula: i.cedula ? refDe("cedula", i.cedula) : null,
    };

    const resultado = await db.transaction(async (tx) => {
      // Un candado por acción: 20 reservas simultáneas se cuentan de a una, así pasan
      // exactamente 5 y no "las que alcanzaron a leer el contador antes de tiempo".
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"antifraude:" + i.accion}))`);

      // El intento cuenta aunque luego se bloquee: un bot que insiste sigue bloqueado.
      const [{ id: intentoId }] = await tx
        .insert(intentos)
        .values({
          accion: i.accion,
          ipRef: refs.ip!,
          dispositivoRef: refs.dispositivo,
          cedulaRef: refs.cedula,
          enMs,
          permitido: true,
        })
        .returning({ id: intentos.id });

      for (const regla of REGLAS) {
        const ref = refs[regla.dimension];
        if (!ref) continue;
        const desde = enMs - regla.ventanaMs;
        const [{ n }] = await tx
          .select({ n: count() })
          .from(intentos)
          .where(and(eq(intentos.accion, i.accion), eq(columna[regla.dimension], ref), gt(intentos.enMs, desde)));
        if (n <= regla.maximo) continue;

        // Supera el umbral. Una sola alerta abierta por regla y origen dentro de la
        // ventana: 15 intentos bloqueados no generan 15 alertas.
        const [abierta] = await tx
          .select({ id: alertas.id })
          .from(alertas)
          .where(
            and(
              eq(alertas.regla, regla.id),
              eq(alertas.accion, i.accion),
              eq(alertas.claveRef, ref),
              eq(alertas.revisada, false),
              gt(alertas.enMs, desde),
            ),
          )
          .orderBy(desc(alertas.enMs))
          .limit(1);

        await tx.update(intentos).set({ permitido: false }).where(eq(intentos.id, intentoId));

        if (abierta) return { permitido: false, alertaId: abierta.id, nueva: false, regla: regla.id };

        const id = `alr-${randomUUID()}`;
        await tx.insert(alertas).values({
          id,
          regla: regla.id,
          accion: i.accion,
          claveRef: ref,
          detalle: `${n} ${NOMBRE_ACCION[i.accion]}: ${regla.descripcion}`,
          en: ahora.toISOString(),
          enMs,
        });
        return { permitido: false, alertaId: id, nueva: true, regla: regla.id };
      }
      return { permitido: true as const };
    });

    if (!resultado.permitido) {
      if (resultado.nueva) {
        await audit.emit({
          tipo: "antifraude.alerta",
          actor: "antifraude",
          datos: { alertaId: resultado.alertaId, regla: resultado.regla, accion: i.accion },
        });
      }
      return { permitido: false, alertaId: resultado.alertaId };
    }
    return { permitido: true };
  } catch (err) {
    // Falla abierta: si el antifraude no puede decidir (base caída), no bloquea el
    // trámite. Es un freno de velocidad, no la autorización: pago verificado, QR de un
    // solo uso y roles siguen protegiendo. Se cuenta y se ve en /api/auditoria/alertas.
    fallosAntifraude.total += 1;
    console.error(`[antifraude] evaluar falló (accion=${i.accion}): ${err instanceof Error ? err.message : "error desconocido"}`);
    return { permitido: true };
  }
}
