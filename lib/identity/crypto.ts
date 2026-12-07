import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

const SCRYPT_KEY_LEN = 64;

export function hashClave(clave: string): string {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(clave, salt, SCRYPT_KEY_LEN).toString("hex");
  return `${salt}:${derived}`;
}

export function verificarClave(clave: string, claveHash: string): boolean {
  const [salt, storedHex] = claveHash.split(":");
  if (!salt || !storedHex) return false;
  const derived = scryptSync(clave, salt, SCRYPT_KEY_LEN);
  const stored = Buffer.from(storedHex, "hex");
  if (derived.length !== stored.length) return false;
  return timingSafeEqual(derived, stored);
}

export function hashOtp(codigo: string, desafioId: string): string {
  return createHash("sha256").update(`${desafioId}:${codigo}`).digest("hex");
}

export function verificarHashHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "hex");
  const bufB = Buffer.from(b, "hex");
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}
