import { NextResponse } from "next/server";
import { conErrores, ipDe } from "@/lib/contracts/http";
import { SESSION_COOKIE_NAME } from "@/lib/identity/jwt";
import { CambiarClaveSchema, cambiarClave, opcionesCookieSesion } from "@/lib/identity/service";

// Cambio de contraseña del personal. Cierra todas sus sesiones y devuelve una nueva cookie.
export const POST = conErrores(async (req) => {
  const body = await req.json().catch(() => null);
  const input = CambiarClaveSchema.parse(body);
  const { sesion, token } = await cambiarClave(req, input, { ip: ipDe(req) });

  const res = NextResponse.json(sesion, { status: 200 });
  res.cookies.set(SESSION_COOKIE_NAME, token, opcionesCookieSesion(req));
  return res;
});
