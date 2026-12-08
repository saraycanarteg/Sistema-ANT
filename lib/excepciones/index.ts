import type { PuertoExcepciones } from "@/lib/contracts";
import { conectar } from "@/lib/servicios";
import { crearExcepcion, estaExcepcionAprobada } from "./service";

export const excepciones: PuertoExcepciones = conectar("excepciones", {
  crear: crearExcepcion,
  estaAprobada: estaExcepcionAprobada,
});
