import type { PuertoExcepciones } from "@/lib/contracts";
import { crearExcepcion, estaExcepcionAprobada } from "./service";

export const excepciones: PuertoExcepciones = {
  crear: crearExcepcion,
  estaAprobada: estaExcepcionAprobada,
};
