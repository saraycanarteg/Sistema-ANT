import { NextResponse } from "next/server";
import { VerificarOtp } from "@/lib/contracts";
import { conErrores, ipDe } from "@/lib/contracts/http";
import { SESSION_COOKIE_NAME } from "@/lib/identity/jwt";
import { opcionesCookieSesion, verificarOtp } from "@/lib/identity/service";

export const POST = conErrores(async (req) => {
  const body = await req.json().catch(() => null);
  const input = VerificarOtp.parse(body);
  const { sesion, token } = await verificarOtp(input, { ip: ipDe(req) });

  const res = NextResponse.json(sesion, { status: 200 });
  res.cookies.set(SESSION_COOKIE_NAME, token, opcionesCookieSesion(req));
  return res;
});
