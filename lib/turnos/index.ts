import type { PuertoTurnos } from "@/lib/contracts";
import { conectar } from "@/lib/servicios";
import { consumirQR, listarDelDia, turnoDe } from "./service";

export const turnos: PuertoTurnos = conectar("turnos", {
  consumirQR,
  listarDelDia,
  turnoDe,
});
