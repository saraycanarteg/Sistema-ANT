import { randomInt } from "node:crypto";
import { ErrorDominio } from "@/lib/contracts";
import { OTP_DEMO } from "@/lib/contracts/seed";

// Cómo llega el código OTP a la persona (RSEG-02, P0.3 del plan de seguridad).
//
// OTP_CANAL=demo     Solo con DEMO_FECHA: el código es siempre OTP_DEMO y no se envía nada.
//                    Es el valor por defecto cuando DEMO_FECHA está definida.
// OTP_CANAL=webhook  POST a OTP_WEBHOOK_URL (pasarela institucional de SMS o correo) con
//                    Authorization: Bearer OTP_WEBHOOK_TOKEN (≥ 32 bytes). Con
//                    ANT_ENTORNO=produccion la URL debe ser https.
//
// Sin un canal válido se falla cerrado (503): nunca se emite un código que nadie puede
// recibir. El código no se escribe en logs ni en la bitácora.

export const ENVIO_TIMEOUT_MS = 5000;
const MIN_TOKEN_BYTES = 32;

export interface ContactoOtp {
  correo: string | null;
  telefono: string | null;
}

export interface EnvioOtp {
  referencia: string;
  codigo: string;
  expiraEn: Date;
  contacto: ContactoOtp;
}

export interface CanalOtp {
  nombre: "demo" | "webhook";
  generarCodigo(): string;
  /** Envía el código y devuelve el destino enmascarado para mostrar en pantalla. */
  enviar(envio: EnvioOtp): Promise<string | null>;
}

export const modoDemo = (): boolean => Boolean(process.env.DEMO_FECHA);

const canalNoDisponible = (detalle: string): ErrorDominio => {
  console.error(`[identity] canal OTP no disponible: ${detalle}`);
  return new ErrorDominio(
    "SERVICIO_NO_DISPONIBLE",
    "No podemos enviar el código de verificación en este momento. Intenta nuevamente más tarde.",
  );
};

export function enmascararCorreo(correo: string): string {
  const [local, dominio] = correo.split("@");
  if (!local || !dominio) return "•••";
  return `${local[0]}•••@${dominio}`;
}

export function enmascararTelefono(telefono: string): string {
  const digitos = telefono.replace(/\D/g, "");
  return `••• ${digitos.slice(-3)}`;
}

const canalDemo: CanalOtp = {
  nombre: "demo",
  generarCodigo: () => OTP_DEMO,
  enviar: async () => null,
};

function urlWebhook(): URL {
  const cruda = process.env.OTP_WEBHOOK_URL;
  if (!cruda) throw canalNoDisponible("OTP_WEBHOOK_URL no está definida");
  let url: URL;
  try {
    url = new URL(cruda);
  } catch {
    throw canalNoDisponible("OTP_WEBHOOK_URL no es una URL válida");
  }
  const produccion = process.env.ANT_ENTORNO === "produccion";
  if (url.protocol !== "https:" && (produccion || url.protocol !== "http:")) {
    throw canalNoDisponible("OTP_WEBHOOK_URL debe usar https en producción");
  }
  return url;
}

function tokenWebhook(): string {
  const token = process.env.OTP_WEBHOOK_TOKEN ?? "";
  if (Buffer.byteLength(token, "utf8") < MIN_TOKEN_BYTES) {
    throw canalNoDisponible("OTP_WEBHOOK_TOKEN debe tener al menos 32 bytes");
  }
  return token;
}

function canalWebhook(): CanalOtp {
  const url = urlWebhook();
  const token = tokenWebhook();
  return {
    nombre: "webhook",
    generarCodigo: () => String(randomInt(100_000, 1_000_000)),
    async enviar({ referencia, codigo, expiraEn, contacto }) {
      const medio = contacto.correo ? "correo" : contacto.telefono ? "sms" : null;
      const destino = contacto.correo ?? contacto.telefono;
      if (!medio || !destino) {
        throw new ErrorDominio(
          "VALIDACION_INVALIDA",
          "No hay un correo ni un teléfono registrado para enviarte el código. Actualiza tus datos en una agencia de la ANT.",
        );
      }
      const minutos = Math.max(1, Math.round((expiraEn.getTime() - Date.now()) / 60_000));
      let res: Response;
      try {
        res = await fetch(url, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
            "Idempotency-Key": referencia,
          },
          body: JSON.stringify({
            referencia,
            medio,
            destino,
            mensaje: `Tu código de verificación de la ANT es ${codigo}. Vence en ${minutos} minutos. No lo compartas con nadie.`,
            expiraEn: expiraEn.toISOString(),
          }),
          redirect: "error",
          signal: AbortSignal.timeout(ENVIO_TIMEOUT_MS),
        });
      } catch (e) {
        const motivo = e instanceof Error && e.name === "TimeoutError" ? "tiempo agotado" : "sin respuesta";
        throw canalNoDisponible(`la pasarela no respondió (${motivo})`);
      }
      if (!res.ok) {
        throw canalNoDisponible(`la pasarela respondió ${res.status}`);
      }
      return medio === "correo" ? enmascararCorreo(destino) : enmascararTelefono(destino);
    },
  };
}

/** Resuelve el canal con la configuración actual; falla cerrado si no hay uno válido. */
export function obtenerCanalOtp(): CanalOtp {
  const configurado = process.env.OTP_CANAL?.trim() || (modoDemo() ? "demo" : "");
  switch (configurado) {
    case "demo":
      if (!modoDemo()) throw canalNoDisponible("OTP_CANAL=demo solo funciona con DEMO_FECHA");
      return canalDemo;
    case "webhook":
      return canalWebhook();
    case "":
      throw canalNoDisponible("OTP_CANAL no está definido");
    default:
      throw canalNoDisponible(`OTP_CANAL desconocido: ${configurado}`);
  }
}
