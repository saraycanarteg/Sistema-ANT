import { CLAVE_PERSONAL_DEMO } from "@/lib/contracts/seed";

// Política de contraseñas del personal (RSEG-02). Se aplica al cambiarla; la clave
// sembrada (CLAVE_PERSONAL_DEMO) no la cumple a propósito, por eso se exige cambiarla.
export const CLAVE_LONGITUD_MINIMA = 12;
const CLAVE_LONGITUD_MAXIMA = 128;
const CLASES_MINIMAS = 3;

const CLAVES_COMUNES = new Set(
  [
    CLAVE_PERSONAL_DEMO,
    "password",
    "contraseña",
    "contrasena",
    "123456789012",
    "qwertyuiop",
    "ecuador",
    "quito",
    "guayaquil",
    "ant",
    "matricula",
    "admin",
  ].map((c) => c.toLowerCase()),
);

function normalizar(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

export interface DatosTitularClave {
  usuario?: string | null;
  nombre?: string | null;
  cedula?: string | null;
}

/** Devuelve los incumplimientos de la política; vacío si la clave es aceptable. */
export function incumplimientosClave(clave: string, titular: DatosTitularClave = {}): string[] {
  const fallas: string[] = [];
  if (clave.length < CLAVE_LONGITUD_MINIMA) {
    fallas.push(`Debe tener al menos ${CLAVE_LONGITUD_MINIMA} caracteres`);
  }
  if (clave.length > CLAVE_LONGITUD_MAXIMA) {
    fallas.push(`Debe tener como máximo ${CLAVE_LONGITUD_MAXIMA} caracteres`);
  }
  const clases = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(clave)).length;
  if (clases < CLASES_MINIMAS) {
    fallas.push("Debe combinar al menos 3 de: minúsculas, mayúsculas, números y símbolos");
  }
  if (/(.)\1{3,}/.test(clave)) {
    fallas.push("No debe repetir el mismo carácter 4 veces seguidas");
  }

  const plana = normalizar(clave);
  const base = plana.replace(/\d+$/, "");
  if (CLAVES_COMUNES.has(clave.toLowerCase()) || CLAVES_COMUNES.has(plana) || CLAVES_COMUNES.has(base)) {
    fallas.push("Es una contraseña demasiado común");
  }

  const personales = [
    titular.usuario,
    titular.cedula,
    ...(titular.nombre ?? "").split(/\s+/),
  ]
    .map((p) => normalizar(p ?? ""))
    .filter((p) => p.length >= 4);
  if (personales.some((p) => plana.includes(p))) {
    fallas.push("No debe contener tu usuario, nombre ni cédula");
  }
  return fallas;
}
