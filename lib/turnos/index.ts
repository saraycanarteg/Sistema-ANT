import type { PuertoTurnos } from "@/lib/contracts";
import { consumirQR, listarDelDia } from "./service";

export const turnos: PuertoTurnos = {
  consumirQR,
  listarDelDia,
};
