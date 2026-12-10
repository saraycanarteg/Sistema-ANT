import { sql } from "drizzle-orm";
import { CIUDADANOS, CLAVE_PERSONAL_DEMO, PERSONAL } from "@/lib/contracts/seed";
import { db } from "@/lib/db";
import { hashClave } from "./crypto";
import { usuarios } from "./schema";

// Correo ficticio en el dominio reservado .example (RFC 2606): nunca llega a nadie real.
function correoFicticio(nombre: string, dominio: string): string {
  const local = nombre
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ".")
    .replace(/(^\.|\.$)/g, "");
  return `${local}@${dominio}`;
}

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
      correo: correoFicticio(u.nombre, "correo.example"),
      sedeId: u.sedeId,
      mfa: false,
      debeCambiarClave: false,
    })),
    ...PERSONAL.map((u) => ({
      id: u.id,
      cedula: u.cedula,
      nombre: u.nombre,
      roles: u.roles,
      usuario: u.usuario,
      claveHash: clavePersonalHash,
      correo: `${u.usuario}@ant.example`,
      sedeId: u.sedeId,
      mfa: true,
      // La clave sembrada es la misma para todo el personal: fuera de demo se cambia al ingresar.
      debeCambiarClave: true,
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
        correo: sql`excluded.correo`,
        telefono: null,
        sedeId: sql`excluded.sede_id`,
        mfa: sql`excluded.mfa`,
        activo: true,
        intentosClaveFallidos: 0,
        bloqueadoHasta: null,
        debeCambiarClave: sql`excluded.debe_cambiar_clave`,
        claveActualizadaEn: null,
      },
    });
}
