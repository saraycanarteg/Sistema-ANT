import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from "node:crypto";

// Dos claves derivadas de VAULT_KEY con HKDF, una por uso (separación de claves):
// la del HMAC seudonimiza y la de AES cifra. Si una se filtra, la otra sigue protegida.
// No se agregan variables de entorno: todo sale de VAULT_KEY.

interface Claves {
  hmac: Buffer;
  aes: Buffer;
}

let cache: Claves | null = null;

function claves(): Claves {
  if (cache) return cache;
  const b64 = process.env.VAULT_KEY;
  if (!b64) throw new Error("VAULT_KEY no está definida");
  const maestra = Buffer.from(b64, "base64");
  if (maestra.length !== 32) throw new Error("VAULT_KEY debe ser de 32 bytes en base64");
  const derivar = (info: string) =>
    Buffer.from(hkdfSync("sha256", maestra, Buffer.alloc(0), info, 32));
  cache = { hmac: derivar("ant/auditoria/hmac/v1"), aes: derivar("ant/auditoria/aes-gcm/v1") };
  return cache;
}

// Referencia determinista de un dato personal: HMAC-SHA256(tipo, valor).
// Sin la clave, no se puede revertir probando todas las cédulas o placas posibles.
export function refDe(tipo: string, valor: string): string {
  return createHmac("sha256", claves().hmac).update(`${tipo}\u0000${valor}`).digest("hex");
}

const b64url = (b: Buffer) => b.toString("base64url");

// AES-256-GCM con IV aleatorio de 12 bytes. La referencia va como dato autenticado
// (AAD): un texto cifrado copiado a otra fila no se puede descifrar.
export function cifrar(texto: string, ref: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", claves().aes, iv);
  c.setAAD(Buffer.from(ref, "utf8"));
  const ct = Buffer.concat([c.update(texto, "utf8"), c.final()]);
  return ["v1", b64url(iv), b64url(c.getAuthTag()), b64url(ct)].join(".");
}

export function descifrar(paquete: string, ref: string): string {
  const [version, iv, tag, ct] = paquete.split(".");
  if (version !== "v1") throw new Error("Versión de cifrado desconocida");
  const d = createDecipheriv("aes-256-gcm", claves().aes, Buffer.from(iv, "base64url"));
  d.setAAD(Buffer.from(ref, "utf8"));
  d.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([d.update(Buffer.from(ct, "base64url")), d.final()]).toString("utf8");
}
