
import { MUNICIPIOS } from "@/lib/contracts/municipios";
import type {
    Fuente,
    ItemPrevalidacion,
    Vehiculo,
} from "@/lib/contracts";

import { FUENTES, obligacionesDemo } from "./fixtures";

export { FUENTES, obligacionesDemo };

export type ConfigFuente = {
    fuente: Fuente;
    caida: boolean;
    latenciaMs: number;
};

const conceptos: Record<Fuente, ItemPrevalidacion["concepto"]> = {
    SRI: "impuesto",
    ANT: "bloqueo",
    MUNICIPIO: "tasa_municipal",
    PREFECTURA: "tasa_prefectura",
    CRTV: "rtv_vigente",
};

export function sinRespuesta(
    fuente: Fuente,
    v: Vehiculo
): ItemPrevalidacion {
    return {
        fuente,
        concepto: conceptos[fuente],
        estado: "sin_respuesta",
        valorUsd: -1,
        detalle: "Fuente sin respuesta; importe desconocido",
        entidad:
            fuente === "MUNICIPIO" || fuente === "CRTV"
                ? MUNICIPIOS[v.municipioId].entidadTransito
                : fuente,
        siguientePaso: "Esperar el reintento automático de la consulta.",
    };
}

export async function consultarFuente(
    fuente: Fuente,
    v: Vehiculo,
    config: ConfigFuente | undefined,
    items: ItemPrevalidacion[],
    maxMs = 2000
): Promise<ItemPrevalidacion[]> {
    const latencia = config?.latenciaMs ?? 100;

    await new Promise<void>((resolve) =>
        setTimeout(resolve, Math.min(latencia, maxMs))
    );

    if (!config || config.caida || latencia >= maxMs) {
        return [sinRespuesta(fuente, v)];
    }

    return items.filter((i) => i.fuente === fuente);
}
