import { antifraude } from "@/lib/antifraude";
import { audit } from "@/lib/audit";
import { excepciones } from "@/lib/excepciones";
import { identity } from "@/lib/identity";
import { integracion } from "@/lib/integracion";
import { pagos } from "@/lib/pagos";
import { registro } from "@/lib/registro";
import { rtv } from "@/lib/rtv";
import { tramites } from "@/lib/tramites";
import { turnos } from "@/lib/turnos";
import type { Modulo } from "./mapa";

// Puertos que /interno/<módulo>/<método> puede atender. Solo lo importa esa ruta: en el
// servicio dueño cada puerto es la implementación local (conectar no lo envuelve).
export const PUERTOS: Record<Modulo, object> = {
  identity,
  excepciones,
  rtv,
  turnos,
  pagos,
  tramites,
  registro,
  integracion,
  audit,
  antifraude,
};
