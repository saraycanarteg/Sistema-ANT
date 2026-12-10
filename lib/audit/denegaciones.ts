import { hoy, type PuertoAudit } from "@/lib/contracts";

// Plan de seguridad P2.1: registrar los accesos denegados (401/403) sin que un escaneo
// llene la bitácora. Por cada origen + código se emite el PRIMER rechazo al instante
// ("acceso.denegado") y los repetidos de la misma ventana se resumen en un solo evento al
// cerrarla ("acceso.denegado_resumen", con el total, cuántas rutas distintas hubo y una
// muestra). Mil peticiones desde un origen dejan dos eventos, aunque sean mil rutas
// distintas (escaneo con diccionario: /api/admin, /api/backup, /api/.env…).
//
// Corre en el proceso que llama (el proxy de cada contenedor), que no tiene VAULT_KEY.
// Por eso aquí no se calcula nada con claves: la IP solo vive en memoria para agrupar y
// viaja a audit.emit en datosPersonales. El servicio de auditoría la cifra en la bóveda
// y en la bitácora queda solo su referencia. Nunca lanza ni deja promesas sin manejar:
// registrar un rechazo no puede convertir un 401/403 en un 500.
// La cuenta vive en memoria: si el proceso se reinicia, solo se pierde el resumen de la
// ventana abierta; el primer rechazo ya quedó en la bitácora.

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
  ip: string;
  actor: string;
  rutas: Map<string, number>; // ruta normalizada → veces (hasta MAX_RUTAS distintas)
  rutasDistintas: number;
}

const MAX_VENTANAS = 5000; // tope de memoria: un barrido con miles de IPs no la agota
const MAX_RUTAS = 200; // rutas que se cuentan por ventana; las demás solo suman al total
const MUESTRA = 10; // rutas más pedidas que van en el resumen

const pareceId = (s: string) => /\d/.test(s) && /^[\w-]{6,}$/.test(s);

export function normalizarRuta(ruta: string): string {
  const camino = String(ruta ?? "").split("?")[0].split("#")[0];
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

  // Ni un fallo síncrono ni una promesa rechazada de la auditoría salen de aquí.
  // Dentro de una función async, un throw síncrono también se vuelve promesa rechazada:
  // un solo .catch cubre los dos casos. La auditoría caída no tumba la respuesta 401/403.
  const emitir = (e: Parameters<PuertoAudit["emit"]>[0]) => {
    const enviar = async () => opciones.emitir(e);
    enviar().catch(() => {});
  };

  const cerrar = (clave: string, v: Ventana) => {
    ventanas.delete(clave);
    if (v.total <= 1) return;
    const muestra = [...v.rutas.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, MUESTRA)
      .map(([ruta, veces]) => ({ ruta, veces }));
    emitir({
      tipo: "acceso.denegado_resumen",
      actor: v.actor,
      datos: { codigo: v.codigo, total: v.total, rutasDistintas: v.rutasDistintas, muestra, ventanaSeg: ventanaMs / 1000 },
      datosPersonales: { ip: v.ip },
    });
  };

  /** Cierra las ventanas vencidas (o todas) y emite sus resúmenes. */
  const vaciar = (todas = false) => {
    try {
      const t = ahora();
      for (const [clave, v] of ventanas) if (todas || t - v.desde >= ventanaMs) cerrar(clave, v);
    } catch {
      // nunca lanza (corre en un setInterval)
    }
  };

  const contarRuta = (v: Ventana, ruta: string) => {
    const veces = v.rutas.get(ruta);
    if (veces !== undefined) {
      v.rutas.set(ruta, veces + 1);
      return;
    }
    v.rutasDistintas++;
    if (v.rutas.size < MAX_RUTAS) v.rutas.set(ruta, 1);
  };

  const registrar = (d: Denegacion) => {
    try {
      const ruta = normalizarRuta(d.ruta);
      const ip = String(d.ip ?? "desconocida").slice(0, 64);
      const clave = `${d.codigo}|${ip}`;
      const t = ahora();

      const abierta = ventanas.get(clave);
      if (abierta && t - abierta.desde < ventanaMs) {
        abierta.total++;
        contarRuta(abierta, ruta);
        return;
      }
      if (abierta) cerrar(clave, abierta);
      if (ventanas.size >= MAX_VENTANAS) {
        const [masVieja, v] = ventanas.entries().next().value!;
        cerrar(masVieja, v);
      }

      const v: Ventana = {
        desde: t,
        total: 1,
        codigo: d.codigo,
        ip,
        actor: d.actor ?? "anonimo",
        rutas: new Map([[ruta, 1]]),
        rutasDistintas: 1,
      };
      ventanas.set(clave, v);
      emitir({ tipo: "acceso.denegado", actor: v.actor, datos: { codigo: v.codigo, ruta }, datosPersonales: { ip } });
    } catch {
      // registrar un rechazo nunca convierte el 401/403 en un 500
    }
  };

  return { registrar, vaciar, abiertas: () => ventanas.size };
}
