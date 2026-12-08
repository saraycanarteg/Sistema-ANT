import { hoy, type PuertoAudit } from "@/lib/contracts";
import { refDe } from "./claves";

// Plan de seguridad P2.1: registrar los accesos denegados (401/403) sin que un escaneo
// llene la bitácora. Por cada origen + ruta + código se emite el PRIMER rechazo al
// instante ("acceso.denegado") y los repetidos de la misma ventana se resumen en un solo
// evento al cerrarla ("acceso.denegado_resumen", con el total). Un escaneo de mil
// peticiones deja dos eventos, no mil.
//
// El origen se guarda como referencia HMAC (la misma que usa antifraude), nunca la IP.
// Las rutas se normalizan (/api/turnos/abc-123 → /api/turnos/:id) para que recorrer ids
// cuente como un solo patrón. La cuenta vive en memoria del proceso: si se reinicia, solo
// se pierde el resumen de la ventana abierta; el primer rechazo ya quedó en la bitácora.

export type CodigoDenegacion = "NO_AUTENTICADO" | "ACCESO_DENEGADO";

export interface Denegacion {
  codigo: CodigoDenegacion;
  ruta: string;
  ip: string;
  actor?: string; // usuarioId si había sesión (403); "anonimo" si no
}

interface Ventana {
  desde: number;
  total: number;
  codigo: CodigoDenegacion;
  ruta: string;
  origenRef: string;
  actor: string;
}

const MAX_VENTANAS = 5000; // tope de memoria: un barrido con miles de IPs no la agota

const pareceId = (s: string) => /\d/.test(s) && /^[\w-]{6,}$/.test(s);

export function normalizarRuta(ruta: string): string {
  const camino = ruta.split("?")[0].split("#")[0];
  return (
    camino
      .split("/")
      .map((s) => (pareceId(s) ? ":id" : s))
      .join("/")
      .slice(0, 120) || "/"
  );
}

export function crearAgrupador(opciones: {
  emitir: PuertoAudit["emit"];
  ventanaMs?: number;
  ahora?: () => number;
}) {
  const ventanaMs = opciones.ventanaMs ?? 60_000;
  const ahora = opciones.ahora ?? (() => hoy().getTime());
  const ventanas = new Map<string, Ventana>();

  const cerrar = (clave: string, v: Ventana) => {
    ventanas.delete(clave);
    if (v.total > 1) {
      void opciones.emitir({
        tipo: "acceso.denegado_resumen",
        actor: v.actor,
        datos: { codigo: v.codigo, ruta: v.ruta, origenRef: v.origenRef, total: v.total, ventanaSeg: ventanaMs / 1000 },
      });
    }
  };

  /** Cierra las ventanas vencidas (o todas) y emite sus resúmenes. */
  const vaciar = (todas = false) => {
    const t = ahora();
    for (const [clave, v] of ventanas) if (todas || t - v.desde >= ventanaMs) cerrar(clave, v);
  };

  const registrar = (d: Denegacion) => {
    const ruta = normalizarRuta(d.ruta);
    const origenRef = refDe("ip", d.ip);
    const clave = `${d.codigo}|${ruta}|${origenRef}`;
    const t = ahora();

    const abierta = ventanas.get(clave);
    if (abierta && t - abierta.desde < ventanaMs) {
      abierta.total++;
      return;
    }
    if (abierta) cerrar(clave, abierta);
    if (ventanas.size >= MAX_VENTANAS) {
      const [masVieja] = ventanas.entries().next().value!;
      cerrar(masVieja, ventanas.get(masVieja)!);
    }

    const v: Ventana = { desde: t, total: 1, codigo: d.codigo, ruta, origenRef, actor: d.actor ?? "anonimo" };
    ventanas.set(clave, v);
    void opciones.emitir({
      tipo: "acceso.denegado",
      actor: v.actor,
      datos: { codigo: v.codigo, ruta, origenRef },
    });
  };

  return { registrar, vaciar, abiertas: () => ventanas.size };
}
