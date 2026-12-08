import { conErrores, ok } from "@/lib/contracts/http";
import { integracion } from "@/lib/integracion";

export const GET = conErrores(async () => ok(await integracion.estado()));
