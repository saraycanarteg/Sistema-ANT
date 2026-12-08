import { CODIGOS, type CodigoError, ErrorDominio } from "@/lib/contracts";
import { ETIQUETA_SERVICIO, esLocal, type Modulo, type NombreServicio, SERVICIO_DE, urlDe } from "./mapa";
import { CABECERA_TOKEN, serializar, tokenServicio } from "./rpc";

// conectar() decide en el arranque si un puerto se usa en este proceso o por HTTP en el
// servicio que lo aloja. Mismas firmas en los dos casos: quien llama no se entera.
//
// Si el servicio dueño no responde (caído, sin red o lento), la llamada no espera de más:
// - timeout por llamada (5 s por defecto) y cortacircuitos: tras 3 fallos seguidos, 10 s
//   sin intentar, para fallar al instante en vez de acumular esperas;
// - siNoResponde decide qué pasa: una función de respaldo, "encolar" (se reintenta en
//   segundo plano y la llamada sigue) o, si no hay nada, SERVICIO_NO_DISPONIBLE (503).
// Los errores de dominio del otro lado (CUPO_AGOTADO, NO_AUTENTICADO…) llegan tal cual.

type Respaldo<T> = { [K in keyof T]?: T[K] | "encolar" };

interface Opciones<T> {
  timeoutMs?: number;
  siNoResponde?: Respaldo<T>;
}

const TIMEOUT_MS = Number(process.env.SERVICIOS_TIMEOUT_MS) || 5000;
const FALLOS_PARA_ABRIR = 3;
const ABIERTO_MS = 10_000;

/** El servicio no contestó: distinto de un error de dominio que sí contestó. */
class NoResponde extends Error {}

// Estado por servicio. performance.now(): son tiempos de red, no fechas de negocio.
const cortes = new Map<NombreServicio, { fallos: number; abiertoHasta: number }>();

function corteDe(s: NombreServicio) {
  let c = cortes.get(s);
  if (!c) {
    c = { fallos: 0, abiertoHasta: 0 };
    cortes.set(s, c);
  }
  return c;
}

async function llamar(modulo: Modulo, metodo: string, args: unknown[], timeoutMs: number) {
  const servicio = SERVICIO_DE[modulo];
  const corte = corteDe(servicio);
  if (performance.now() < corte.abiertoHasta) throw new NoResponde();

  let res: Response;
  let cuerpo: { valor?: unknown; error?: { codigo: CodigoError; mensaje: string } } | null;
  try {
    res = await fetch(`${urlDe(servicio)}/interno/${modulo}/${metodo}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", [CABECERA_TOKEN]: tokenServicio() },
      body: JSON.stringify({ args: args.map(serializar) }),
      signal: AbortSignal.timeout(timeoutMs),
      cache: "no-store",
    });
    cuerpo = await res.json();
  } catch {
    cuerpo = null;
  }
  if (!cuerpo) {
    corte.fallos += 1;
    if (corte.fallos >= FALLOS_PARA_ABRIR) corte.abiertoHasta = performance.now() + ABIERTO_MS;
    throw new NoResponde();
  }

  corte.fallos = 0;
  if (cuerpo.error) {
    const codigo = cuerpo.error.codigo in CODIGOS ? cuerpo.error.codigo : "ERROR_INTERNO";
    throw new ErrorDominio(codigo, cuerpo.error.mensaje);
  }
  return cuerpo.valor;
}

// Cola de reintentos en memoria para lo que no puede perderse ni frenar a quien llama
// (audit.emit). Conserva el orden; si el proceso se reinicia, lo pendiente se pierde.
const MAX_COLA = 1000;
const cola: { tarea: () => Promise<unknown>; nombre: string }[] = [];
let descartados = 0;
let vaciando = false;

async function vaciarCola() {
  if (vaciando) return;
  vaciando = true;
  try {
    while (cola.length) {
      try {
        await cola[0].tarea();
      } catch (e) {
        if (e instanceof NoResponde) break; // sigue caído: se reintenta en el próximo ciclo
        descartados += 1; // respondió con error: reintentar no lo arregla
        console.error(`[servicios] ${cola[0].nombre} descartado: ${e instanceof Error ? e.message : e}`);
      }
      cola.shift();
    }
  } finally {
    vaciando = false;
  }
}

function encolar(tarea: () => Promise<unknown>, nombre: string) {
  if (cola.length >= MAX_COLA) {
    cola.shift();
    descartados += 1;
  }
  cola.push({ tarea, nombre });
}

let reintentos: ReturnType<typeof setInterval> | null = null;
function programarReintentos() {
  reintentos ??= setInterval(() => void vaciarCola(), 5000);
}

/** Para /interno/salud: llamadas esperando a que vuelva su servicio. */
export const estadoCola = () => ({ pendientes: cola.length, descartados });

export function conectar<T extends object>(modulo: Modulo, local: T, opciones: Opciones<T> = {}): T {
  if (esLocal(modulo)) return local;

  const servicio = SERVICIO_DE[modulo];
  const timeoutMs = opciones.timeoutMs ?? TIMEOUT_MS;
  const remoto: Record<string, (...args: unknown[]) => Promise<unknown>> = {};

  for (const metodo of Object.keys(local)) {
    const respaldo = opciones.siNoResponde?.[metodo as keyof T] as
      | ((...args: unknown[]) => Promise<unknown>)
      | "encolar"
      | undefined;

    remoto[metodo] = async (...args) => {
      // Con eventos esperando en la cola, los nuevos van detrás para no alterar el orden.
      if (respaldo === "encolar" && cola.length) {
        encolar(() => llamar(modulo, metodo, args, timeoutMs), `${modulo}.${metodo}`);
        void vaciarCola();
        return undefined;
      }
      try {
        return await llamar(modulo, metodo, args, timeoutMs);
      } catch (e) {
        if (!(e instanceof NoResponde)) throw e;
        if (respaldo === "encolar") {
          programarReintentos();
          encolar(() => llamar(modulo, metodo, args, timeoutMs), `${modulo}.${metodo}`);
          return undefined;
        }
        if (respaldo) return respaldo(...args);
        throw new ErrorDominio(
          "SERVICIO_NO_DISPONIBLE",
          `El servicio de ${ETIQUETA_SERVICIO[servicio]} no está disponible. Intenta en unos minutos.`,
        );
      }
    };
  }
  return remoto as T;
}
