import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

// Cliente único. postgres.js no se conecta hasta la primera consulta, así que importar
// este archivo no abre conexiones (el build del CI corre sin base).
// DATABASE_URL es un rol sin DDL (scripts/db/roles.ts). El respaldo no lleva clave: si
// falta la variable, la conexión falla en vez de entrar como dueño de las tablas.
const url = process.env.DATABASE_URL ?? "postgres://ant_app@localhost:5434/ant";
const g = globalThis as unknown as { __sql?: ReturnType<typeof postgres> };

export const sql = g.__sql ?? postgres(url, { max: 10 });
if (process.env.NODE_ENV !== "production") g.__sql = sql;

export const db = drizzle({ client: sql });
