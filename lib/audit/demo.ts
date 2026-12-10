import { desc, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { ErrorDominio } from "@/lib/contracts";
import { registrar } from "./bitacora";
import { eventos } from "./schema";

// SOLO DEMO (escenario E9, caso de abuso MA-04). La app INTENTA lo que haría alguien que
// tomó el servidor: apagar el trigger de solo inserción, cambiar un evento y encenderlo de
// nuevo. Con el rol mínimo (scripts/db/roles.ts) la base lo rechaza: la app no es dueña
// de las tablas y no puede apagar triggers. Ese rechazo es el resultado esperado de la
// demo y queda en la bitácora. Para ver qué pasa si quien altera es un DBA con la clave
// del dueño: pnpm db:alterar-bitacora, y la verificación de la cadena lo descubre.
// La ruta solo funciona con DEMO_FECHA definida (bandera de demo, no NODE_ENV) y para
// auditor o supervisor.

export const demoHabilitada = () => Boolean(process.env.DEMO_FECHA);

const PERMISO_DENEGADO = "42501";

// Drizzle envuelve el error del driver: el código de Postgres viene en "cause".
function codigoPg(e: unknown): string | undefined {
  const err = e as { code?: unknown; cause?: { code?: unknown } } | null;
  const codigo = err?.cause?.code ?? err?.code;
  return typeof codigo === "string" ? codigo : undefined;
}

export type ResultadoIntento =
  | { bloqueado: true; seq: number; mensaje: string }
  | { bloqueado: false; seqAlterado: number; mensaje: string };

export async function intentarAlterar(seqPedido: number | undefined, actor: string): Promise<ResultadoIntento> {
  if (!demoHabilitada()) throw new ErrorDominio("ACCESO_DENEGADO", "Solo disponible en modo demo");

  const [ultimo] = await db.select({ seq: eventos.seq }).from(eventos).orderBy(desc(eventos.seq)).limit(1);
  if (!ultimo || ultimo.seq < 2) throw new ErrorDominio("RECURSO_NO_ENCONTRADO", "La bitácora necesita al menos 2 eventos");
  // Por defecto, un evento del medio: si llegara a alterarse, la ruptura se ve "en mitad de la historia".
  const seq = seqPedido ?? Math.ceil(ultimo.seq / 2);
  if (seq < 1 || seq > ultimo.seq) throw new ErrorDominio("RECURSO_NO_ENCONTRADO", `No existe el evento ${seq}`);

  try {
    await db.transaction(async (tx) => {
      await tx.execute(sql`alter table auditoria.eventos disable trigger eventos_sin_update_delete`);
      await tx.execute(sql`update auditoria.eventos set actor = 'admin.base.datos' where seq = ${seq}`);
      await tx.execute(sql`alter table auditoria.eventos enable trigger eventos_sin_update_delete`);
    });
  } catch (e) {
    if (codigoPg(e) !== PERMISO_DENEGADO) throw e;
    await registrar({ tipo: "auditoria.alteracion_bloqueada", actor, datos: { seqObjetivo: seq } });
    return {
      bloqueado: true,
      seq,
      mensaje: `PostgreSQL rechazó apagar el trigger: la app no es dueña de las tablas. El evento ${seq} sigue intacto y el intento quedó registrado.`,
    };
  }

  // Solo llega aquí si la app se conecta como dueña de las tablas (configuración antigua).
  await registrar({ tipo: "auditoria.demo_alteracion", actor, datos: { seqAlterado: seq } });
  return {
    bloqueado: false,
    seqAlterado: seq,
    mensaje: `La app pudo alterar el evento ${seq} porque se conecta como dueña de las tablas. La verificación lo detecta, pero la app debería entrar con el rol mínimo (ant_app).`,
  };
}
