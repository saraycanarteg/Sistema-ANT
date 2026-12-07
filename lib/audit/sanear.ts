import { canonico } from "./cadena";
import { refDe } from "./claves";

// Saneo defensivo de lo que llega a audit.emit. La regla "sin cédula ni placa en claro"
// se cumple aunque otro módulo se equivoque: el dato pasa a la bóveda, en el evento queda
// "boveda:<ref>" y el campo se anota en _sanitizado para ver quién lo mandó mal.

export const PREFIJO_REF = "boveda:";

// Palabras de nombres de campo que indican un dato personal (se comparan por palabra:
// "propietarioId" → ["propietario", "id"]; así "provincia" no cae por contener "vin").
const PALABRAS_SENSIBLES = new Set([
  "cedula",
  "identificacion",
  "ruc",
  "placa",
  "vin",
  "nombre",
  "nombres",
  "apellido",
  "apellidos",
  "propietario",
  "representante",
  "correo",
  "email",
  "telefono",
  "celular",
  "direccion",
  "ip",
  "device",
]);

const palabras = (clave: string) =>
  clave
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

export const claveSensible = (clave: string) => palabras(clave).some((p) => PALABRAS_SENSIBLES.has(p));

// Cédula ecuatoriana: provincia 01–24 o 30, tercer dígito menor que 6 y dígito
// verificador por módulo 10 (coeficientes 2,1,2,1…). Así no se tapa cualquier número
// de 10 dígitos (un teléfono 09… no pasa: su tercer dígito es 9).
export function cedulaValida(c: string): boolean {
  if (!/^\d{10}$/.test(c)) return false;
  const provincia = Number(c.slice(0, 2));
  if (!((provincia >= 1 && provincia <= 24) || provincia === 30)) return false;
  if (Number(c[2]) >= 6) return false;
  let suma = 0;
  for (let i = 0; i < 9; i++) {
    let p = Number(c[i]) * (i % 2 === 0 ? 2 : 1);
    if (p > 9) p -= 9;
    suma += p;
  }
  return (10 - (suma % 10)) % 10 === Number(c[9]);
}

// RUC de persona natural = cédula + "001". El de una sociedad (tercer dígito 9) no es
// un dato personal y se deja como está.
const rucPersonaNatural = (s: string) => /^\d{13}$/.test(s) && s.endsWith("001") && cedulaValida(s.slice(0, 10));

export const RE_PLACA = /\b[A-Za-z]{3}-\d{3,4}\b/g;
const RE_NUMERO = /\b\d{10}(?:\d{3})?\b/g;
const placaExacta = (s: string) => /^[A-Za-z]{3}-\d{3,4}$/.test(s);

export interface DatoBoveda {
  ref: string;
  tipo: string;
  valor: string;
}

export interface Saneado {
  tramiteId: string | null;
  actor: string;
  datos: Record<string, unknown>;
  boveda: DatoBoveda[];
  titularRef: string | null;
  sanitizados: string[];
}

class Saneador {
  private readonly datosBoveda = new Map<string, DatoBoveda>();
  readonly campos = new Set<string>();
  titularRef: string | null = null;

  get boveda() {
    return [...this.datosBoveda.values()];
  }

  // Guarda el valor en la bóveda y devuelve el texto que lo reemplaza en el evento.
  guardar(tipo: string, valor: string): string {
    const ref = refDe(tipo, valor);
    this.datosBoveda.set(ref, { ref, tipo, valor });
    if (tipo === "cedula" && !this.titularRef) this.titularRef = ref;
    return PREFIJO_REF + ref;
  }

  // Un mismo dato tiene la misma referencia sin importar cómo se llamó el campo
  // (cedula, cedulaSolicitante, propietarioId…): eso permite borrar todo de una persona.
  guardarValor(valor: unknown, tipoPorDefecto: string): string {
    const texto = typeof valor === "string" ? valor.trim() : canonico(valor);
    if (cedulaValida(texto)) return this.guardar("cedula", texto);
    if (rucPersonaNatural(texto)) return this.guardar("cedula", texto.slice(0, 10));
    if (placaExacta(texto)) return this.guardar("placa", texto.toUpperCase());
    return this.guardar(tipoPorDefecto, texto);
  }

  texto(ruta: string, s: string): string {
    let cambiado = false;
    const salida = s
      .replace(RE_PLACA, (m) => {
        cambiado = true;
        return this.guardar("placa", m.toUpperCase());
      })
      .replace(RE_NUMERO, (m) => {
        if (cedulaValida(m) || rucPersonaNatural(m)) {
          cambiado = true;
          return this.guardar("cedula", m.slice(0, 10));
        }
        return m;
      });
    if (cambiado) this.campos.add(ruta);
    return salida;
  }

  valor(ruta: string, v: unknown): unknown {
    if (typeof v === "string") return this.texto(ruta, v);
    if (typeof v === "number" && Number.isInteger(v) && cedulaValida(String(v))) {
      this.campos.add(ruta);
      return this.guardar("cedula", String(v));
    }
    if (Array.isArray(v)) return v.map((x, i) => this.valor(`${ruta}[${i}]`, x));
    if (v && typeof v === "object") {
      const salida: Record<string, unknown> = {};
      for (const [k, x] of Object.entries(v)) {
        const rutaK = `${ruta}.${k}`;
        if (claveSensible(k) && x !== null && x !== "") {
          this.campos.add(rutaK);
          salida[k] = this.guardarValor(x, palabras(k).join("_"));
        } else {
          salida[k] = this.valor(rutaK, x);
        }
      }
      return salida;
    }
    return v;
  }
}

// Convierte la entrada de emit en lo que se guarda: sin datos personales en claro.
export function sanear(e: {
  tramiteId?: string;
  actor: string;
  datos?: Record<string, unknown>;
  datosPersonales?: Record<string, unknown>;
}): Saneado {
  const s = new Saneador();
  // Normaliza como JSON (fechas a texto, sin undefined) para que lo que se hashea
  // sea exactamente lo que se guarda y se vuelve a leer.
  const crudo = JSON.parse(JSON.stringify(e.datos ?? {})) as Record<string, unknown>;
  const datos = s.valor("datos", crudo) as Record<string, unknown>;

  // Uso correcto: los datos personales llegan aparte y van directo a la bóveda.
  const refs: Record<string, string> = {};
  for (const [k, v] of Object.entries(e.datosPersonales ?? {})) {
    if (v === undefined || v === null || v === "") continue;
    refs[k] = s.guardarValor(v, palabras(k).join("_") || "dato").slice(PREFIJO_REF.length);
  }

  const tramiteId = e.tramiteId ? s.texto("tramiteId", e.tramiteId) : null;
  const actor = s.texto("actor", e.actor);

  if (Object.keys(refs).length) datos._boveda = refs;
  const sanitizados = [...s.campos].map((c) => c.replace(/^datos\./, ""));
  if (sanitizados.length) datos._sanitizado = sanitizados;

  return { tramiteId, actor, datos, boveda: s.boveda, titularRef: s.titularRef, sanitizados };
}
