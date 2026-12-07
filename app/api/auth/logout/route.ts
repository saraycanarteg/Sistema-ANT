import { NextResponse } from "next/server";
import { conErrores } from "@/lib/contracts/http";
import { SESSION_COOKIE_NAME } from "@/lib/identity/jwt";
import { cerrarSesion, esPeticionHttps } from "@/lib/identity/service";

export const POST = conErrores(async (req) => {
  await cerrarSesion(req);
  const res = NextResponse.json({ ok: true }, { status: 200 });
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: esPeticionHttps(req),
    path: "/",
    maxAge: 0,
  });
  return res;
});
