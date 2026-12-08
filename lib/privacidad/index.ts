import { randomUUID } from "node:crypto";
import { and, asc, count, eq, or } from "drizzle-orm";
import { db } from "@/lib/db";
import { ErrorDominio, hoy, MUNICIPIOS, type SolicitudDerechos, type SolicitudRegistrada } from "@/lib/contracts";
import { audit } from "@/lib/audit";
import { cifrar, descifrar, refDe } from "@/lib/audit/claves";
import { cedulaValida } from "@/lib/audit/sanear";
import { boveda, intentos, solicitudesDerechos } from "@/lib/audit/schema";

// Dueño: Kenned. Derechos LOPDP: acceso, rectificación y eliminación.
// La solicitud llega por un formulario PÚBLICO, así que nunca se devuelven datos ni se
// borra nada al instante: quien conozca una cédula ajena no puede ver ni borrar datos de
// otro. Se registra, y un auditor la atiende tras verificar la identidad (plazo: 10 días).

const DIA_MS = 86_400_000;
// Mismo plazo en los tres municipios (slaDerechosDias); se toma el más estricto.
const PLAZO_DIAS = Math.min(...Object.values(MUNICIPIOS).map((m) => m.slaDerechosDias));

export async function registrarSolicitud(s: SolicitudDerechos): Promise<SolicitudRegistrada> {
  if (!cedulaValida(s.cedula)) throw new ErrorDominio("VALIDACION_INVALIDA", "Cédula inválida");
  const ahora = hoy();
  const id = `lopdp-${randomUUID()}`;
  const venceEn = new Date(ahora.getTime() + PLAZO_DIAS * DIA_MS).toISOString();
  await db.insert(solicitudesDerechos).values({
    id,
    tipo: s.tipo,
    titularRef: refDe("cedula", s.cedula),
    contactoCifrado: cifrar(JSON.stringify({ correo: s.correo, detalle: s.detalle }), id),
    creadaEn: ahora.toISOString(),
    venceEn,
  });
  // Sin cédula ni correo en el evento: la solicitud se identifica por su id.
  await audit.emit({ tipo: "lopdp.solicitud_registrada", actor: "publico", datos: { solicitudId: id, tipo: s.tipo, venceEn } });
  return { id, venceEn };
}

export interface SolicitudParaAuditor {
  id: string;
  tipo: string;
  estado: string;
  correo: string;
  detalle: string;
  creadaEn: string;
  venceEn: string;
  diasRestantes: number; // negativo: vencida
  resueltaEn: string | null;
  resolucion: string | null;
  datosEnBoveda: Record<string, number>; // cuántos datos guardamos de esa persona, por tipo
  intentosAntifraude: number;
}

// Lo que guardamos de una persona: su cédula y lo que se guardó junto a ella.
const deTitular = (ref: string) => or(eq(boveda.ref, ref), eq(boveda.titularRef, ref));

async function resumenTitular(ref: string) {
  const filas = await db.select({ tipo: boveda.tipo, n: count() }).from(boveda).where(deTitular(ref)).groupBy(boveda.tipo);
  const [{ n: nIntentos }] = await db.select({ n: count() }).from(intentos).where(eq(intentos.cedulaRef, ref));
  return { datosEnBoveda: Object.fromEntries(filas.map((f) => [f.tipo, f.n])), intentosAntifraude: nIntentos };
}

export async function listarSolicitudes(auditorId: string): Promise<SolicitudParaAuditor[]> {
  const ahora = hoy().getTime();
  const filas = await db.select().from(solicitudesDerechos).orderBy(asc(solicitudesDerechos.venceEn));
  const salida = await Promise.all(
    filas.map(async (f) => {
      const contacto = JSON.parse(descifrar(f.contactoCifrado, f.id)) as { correo: string; detalle: string };
      return {
        id: f.id,
        tipo: f.tipo,
        estado: f.estado,
        correo: contacto.correo,
        detalle: contacto.detalle,
        creadaEn: f.creadaEn,
        venceEn: f.venceEn,
        diasRestantes: Math.ceil((new Date(f.venceEn).getTime() - ahora) / DIA_MS),
        resueltaEn: f.resueltaEn,
        resolucion: f.resolucion,
        ...(await resumenTitular(f.titularRef)),
      };
    }),
  );
  // Ver datos personales descifrados también deja rastro.
  await audit.emit({ tipo: "lopdp.solicitudes_consultadas", actor: auditorId, datos: { total: salida.length } });
  return salida;
}

export async function resolverSolicitud(
  id: string,
  r: { decision: "atendida" | "rechazada"; nota: string },
  auditorId: string,
) {
  const [s] = await db.select().from(solicitudesDerechos).where(eq(solicitudesDerechos.id, id));
  if (!s) throw new ErrorDominio("RECURSO_NO_ENCONTRADO", "Solicitud no encontrada");
  if (s.estado !== "pendiente") throw new ErrorDominio("TRANSICION_INVALIDA", "La solicitud ya fue resuelta");

  let borrados = { boveda: 0, intentos: 0 };
  await db.transaction(async (tx) => {
    // Eliminación: se borra de la bóveda y de antifraude todo lo de esa persona. La
    // cadena NO se rompe: los eventos solo guardan referencias "boveda:<ref>", que ahora
    // apuntan a nada. El registro vehicular no se toca (la ley exige conservarlo).
    if (r.decision === "atendida" && s.tipo === "eliminacion") {
      const b = await tx.delete(boveda).where(deTitular(s.titularRef)).returning({ ref: boveda.ref });
      const i = await tx.delete(intentos).where(eq(intentos.cedulaRef, s.titularRef)).returning({ id: intentos.id });
      borrados = { boveda: b.length, intentos: i.length };
    }
    const actualizadas = await tx
      .update(solicitudesDerechos)
      .set({ estado: r.decision, resueltaEn: hoy().toISOString(), resueltaPor: auditorId, resolucion: r.nota })
      .where(and(eq(solicitudesDerechos.id, id), eq(solicitudesDerechos.estado, "pendiente")))
      .returning({ id: solicitudesDerechos.id });
    // Dos auditores resolviendo a la vez: solo uno gana.
    if (!actualizadas.length) throw new ErrorDominio("TRANSICION_INVALIDA", "La solicitud ya fue resuelta");
  });

  await audit.emit({
    tipo: r.decision === "atendida" && s.tipo === "eliminacion" ? "lopdp.eliminacion_ejecutada" : "lopdp.solicitud_resuelta",
    actor: auditorId,
    datos: { solicitudId: id, tipo: s.tipo, decision: r.decision, borrados },
  });
  return { id, estado: r.decision, borrados };
}
