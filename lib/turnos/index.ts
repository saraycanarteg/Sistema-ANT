import type { PuertoTurnos } from "@/lib/contracts";
import { conectar } from "@/lib/servicios";
import { consumirQR, listarDelDia } from "./service";

export const turnos: PuertoTurnos = conectar("turnos", {
  consumirQR,
  listarDelDia,
});
