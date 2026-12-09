import { desc, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { ErrorDominio } from "@/lib/contracts";
import { registrar } from "./bitacora";
import { eventos } from "./schema";

// SOLO DEMO. Simula a un administrador con acceso directo a la base que apaga el trigger,
// cambia un evento y vuelve a encenderlo para no dejar huella. La verificación de la
// cadena lo descubre igual: ese es el punto de la demo (escenario E9, caso de abuso MA-04).
// La ruta solo funciona con DEMO_FECHA definida (bandera de demo, no NODE_ENV: la app de
// la demo corre como build de producción) y para auditor o supervisor.

export const demoHabilitada = () => Boolean(process.env.DEMO_FECHA);

export async function alterarEvento(seqPedido: number | undefined, actor: string) {
  if (!demoHabilitada()) throw new ErrorDominio("ACCESO_DENEGADO", "Solo disponible en modo demo");

  const [ultimo] = await db.select({ seq: eventos.seq }).from(eventos).orderBy(desc(eventos.seq)).limit(1);
  if (!ultimo || ultimo.seq < 2) throw new ErrorDominio("RECURSO_NO_ENCONTRADO", "La bitácora necesita al menos 2 eventos");
  // Por defecto, un evento del medio: la ruptura se ve "en mitad de la historia".
  const seq = seqPedido ?? Math.ceil(ultimo.seq / 2);
  if (seq < 1 || seq > ultimo.seq) throw new ErrorDominio("RECURSO_NO_ENCONTRADO", `No existe el evento ${seq}`);

  await db.transaction(async (tx) => {
    await tx.execute(sql`alter table auditoria.eventos disable trigger eventos_sin_update_delete`);
    await tx.execute(sql`update auditoria.eventos set actor = 'admin.base.datos' where seq = ${seq}`);
    await tx.execute(sql`alter table auditoria.eventos enable trigger eventos_sin_update_delete`);
  });

  // Quién pulsó el botón de demo también queda en la bitácora (al final de la cadena).
  await registrar({ tipo: "auditoria.demo_alteracion", actor, datos: { seqAlterado: seq } });
  return { seqAlterado: seq, mensaje: `Se alteró el evento ${seq} con el trigger apagado. Ejecuta la verificación.` };
}
