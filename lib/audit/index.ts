import type { PuertoAudit } from "@/lib/contracts";
import { conectar } from "@/lib/servicios";
import { registrar } from "./bitacora";
import { crearAgrupador } from "./denegaciones";

// Puerto público (dueño: Kenned). Firma congelada en lib/contracts/puertos.ts.
// emit sanea lo que reciba, cifra los datos personales en la bóveda, encadena el evento
// con SHA-256 y nunca lanza: si algo falla, se cuenta y se ve en /api/auditoria/verificar.
// Con servicios separados, si auditoría no responde el evento espera en cola y se reintenta.
export const audit: PuertoAudit = conectar(
  "audit",
  { emit: registrar },
  { timeoutMs: 3000, siNoResponde: { emit: "encolar" } },
);

// Accesos denegados (401/403) agrupados por ventana: ver lib/audit/denegaciones.ts.
// Uso (proxy o conErrores): registrarDenegacion({ codigo, ruta, ip, actor }). No lanza.
// Fuera del puerto congelado: si se quiere en PuertoAudit, se pide a Saray.
const g = globalThis as unknown as { __denegaciones?: ReturnType<typeof crearAgrupador> };
const agrupador = (g.__denegaciones ??= (() => {
  const a = crearAgrupador({ emitir: (e) => audit.emit(e) });
  setInterval(() => a.vaciar(), 60_000).unref(); // no mantiene vivo el proceso
  return a;
})());
export const registrarDenegacion = agrupador.registrar;
