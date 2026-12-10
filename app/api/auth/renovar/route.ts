import { NextResponse } from "next/server";
import { conErrores } from "@/lib/contracts/http";
import { SESSION_COOKIE_NAME } from "@/lib/identity/jwt";
import { opcionesCookieSesion, renovarSesion } from "@/lib/identity/service";

// Renovación de la sesión mientras se usa (P2.1 del plan de seguridad). El cliente la llama en la
// segunda mitad de la vida del token; antes responde la sesión sin tocar la cookie. Va siempre al
// servicio de identidad (gateway), así que si identidad cae no hay renovación y el token vence.
export const POST = conErrores(async (req) => {
  const { sesion, token } = await renovarSesion(req);
  const res = NextResponse.json(sesion, { status: 200 });
  if (token) {
    res.cookies.set(SESSION_COOKIE_NAME, token, opcionesCookieSesion(req, new Date(sesion.expiraEn)));
  }
  return res;
});
