import { hoyISO } from "@/lib/contracts";
import { conErrores, ok } from "@/lib/contracts/http";
import { integracion } from "@/lib/integracion";
import { servicioActual, SERVICIOS, urlDe } from "@/lib/servicios";

// Prueba de humo: responde aunque los módulos sigan en stub. Con servicios separados la
// atiende el contenedor web y dice cuáles responden; una caída no la tumba (ok sigue true).
async function latido(url: string): Promise<"arriba" | "caido"> {
  try {
    const res = await fetch(`${url}/interno/salud`, { signal: AbortSignal.timeout(1500), cache: "no-store" });
    return res.ok ? "arriba" : "caido";
  } catch {
    return "caido";
  }
}

export const GET = conErrores(async () => {
  const servicios = servicioActual()
    ? Object.fromEntries(await Promise.all(SERVICIOS.map(async (s) => [s, await latido(urlDe(s))])))
    : undefined;
  const estadoIntegracion = await integracion.estado().catch(() => null);
  return ok({ ok: true, hoy: hoyISO(), integracion: estadoIntegracion, servicios });
});
