// Solo CI: entra como auditor1 y guarda la bitácora exportada en el archivo indicado, para
// que lib/audit/verificador-externo.mjs la revise sin depender del código de la app.
// Uso: node --import tsx .github/ci/exportar-bitacora.ts bitacora.json
import { writeFileSync } from "node:fs";
import { CLAVE_PERSONAL_DEMO, OTP_DEMO } from "@/lib/contracts/seed";

const BASE_URL = process.env.BASE_URL ?? "http://localhost:3000";
const USUARIO = "auditor1";
const headers = { "Content-Type": "application/json", "x-forwarded-for": "198.51.100.200" };

async function main() {
  const [archivo] = process.argv.slice(2);
  if (!archivo) throw new Error("Uso: exportar-bitacora.ts <archivo.json>");

  const otp = await fetch(`${BASE_URL}/api/auth/otp`, {
    method: "POST",
    headers,
    body: JSON.stringify({ usuario: USUARIO, clave: CLAVE_PERSONAL_DEMO }),
  });
  if (!otp.ok) throw new Error(`OTP falló (${otp.status})`);

  const verify = await fetch(`${BASE_URL}/api/auth/verify`, {
    method: "POST",
    headers,
    body: JSON.stringify({ identificador: USUARIO, codigo: OTP_DEMO }),
  });
  const cookie = verify.headers.get("set-cookie")?.split(";")[0];
  if (!verify.ok || !cookie) throw new Error(`Verify falló (${verify.status})`);

  const res = await fetch(`${BASE_URL}/api/auditoria/exportar`, { headers: { Cookie: cookie } });
  if (!res.ok) throw new Error(`Exportar falló (${res.status})`);
  writeFileSync(archivo, await res.text());
  console.log(`Bitácora exportada en ${archivo}`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
