import { NextResponse } from "next/server";

// STUB de Fase 0 (dueño: Carlos): deja pasar todo. Debe exigir sesión en /staff y /api,
// salvo las rutas públicas (auth, tablero, sedes, calendario, estado de integración, LOPDP).
export function proxy() {
  return NextResponse.next();
}

export const config = { matcher: ["/staff/:path*", "/api/:path*"] };
