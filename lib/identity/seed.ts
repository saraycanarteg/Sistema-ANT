import { sql } from "drizzle-orm";
import { CIUDADANOS, CLAVE_PERSONAL_DEMO, PERSONAL } from "@/lib/contracts/seed";
import { db } from "@/lib/db";
import { hashClave } from "./crypto";
import { usuarios } from "./schema";

export async function seed(): Promise<void> {
  const clavePersonalHash = hashClave(CLAVE_PERSONAL_DEMO);
  const todos = [
    ...CIUDADANOS.map((u) => ({
      id: u.id,
      cedula: u.cedula,
      nombre: u.nombre,
      roles: u.roles,
      usuario: null,
      claveHash: null,
      sedeId: u.sedeId,
      mfa: false,
    })),
    ...PERSONAL.map((u) => ({
      id: u.id,
      cedula: u.cedula,
      nombre: u.nombre,
      roles: u.roles,
      usuario: u.usuario,
      claveHash: clavePersonalHash,
      sedeId: u.sedeId,
      mfa: true,
    })),
  ];

  await db
    .insert(usuarios)
    .values(todos)
    .onConflictDoUpdate({
      target: usuarios.id,
      set: {
        cedula: sql`excluded.cedula`,
        nombre: sql`excluded.nombre`,
        roles: sql`excluded.roles`,
        usuario: sql`excluded.usuario`,
        claveHash: sql`excluded.clave_hash`,
        sedeId: sql`excluded.sede_id`,
        mfa: sql`excluded.mfa`,
        activo: true,
        intentosClaveFallidos: 0,
        bloqueadoHasta: null,
      },
    });
}
