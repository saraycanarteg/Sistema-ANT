import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { hoy } from "@/lib/contracts";

const secreto = () => {
  const valor = process.env.QR_SECRET;
  if (!valor || valor.length < 32) throw new Error("QR_SECRET debe tener al menos 32 caracteres");
  return valor;
};

export function firmarToken(turnoId: string, expiraEn: Date): string {
  const exp = Math.floor(expiraEn.getTime() / 1000);
  const cuerpo = `${turnoId}.${exp}`;
  const firma = createHmac("sha256", secreto()).update(cuerpo).digest("base64url");
  return `${cuerpo}.${firma}`;
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function verificarToken(token: string): { turnoId: string; expiraEn: Date } | null {
  const partes = token.split(".");
  if (partes.length !== 3) return null;
  const [turnoId, expTxt, firma] = partes;
  const exp = Number(expTxt);
  if (!turnoId || !Number.isSafeInteger(exp)) return null;

  const esperada = createHmac("sha256", secreto()).update(`${turnoId}.${exp}`).digest("base64url");
  const a = Buffer.from(firma);
  const b = Buffer.from(esperada);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  const expiraEn = new Date(exp * 1000);
  if (expiraEn.getTime() <= hoy().getTime()) return null;
  return { turnoId, expiraEn };
}
