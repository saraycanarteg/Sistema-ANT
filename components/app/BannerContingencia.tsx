"use client";

import { useEffect, useState } from "react";
import { Unplug } from "lucide-react";
import { api } from "@/lib/api";
import type { EstadoIntegracion } from "@/lib/contracts";
import { Aviso } from "./Aviso";

const CADA_MS = 15_000;

/** Aviso de modo degradado: el registro nacional (legado) está caído y los cierres quedan en cola. */
export function BannerContingencia() {
  const [estado, setEstado] = useState<EstadoIntegracion | null>(null);

  useEffect(() => {
    let vigente = true;
    const consultar = () => {
      void api.integracion
        .estado()
        .then((e) => vigente && setEstado(e))
        .catch(() => undefined);
    };
    consultar();
    const t = setInterval(consultar, CADA_MS);
    return () => {
      vigente = false;
      clearInterval(t);
    };
  }, []);

  if (estado?.legado !== "caido") return null;
  return (
    <div className="mb-5">
      <Aviso tono="aviso" icono={<Unplug />} titulo="El registro nacional está en contingencia">
        Puedes consultar, pagar y reservar turno con normalidad. Los cierres de matrícula quedan en cola
        {estado.pendientes > 0 && ` (${estado.pendientes} pendientes)`} y se completan solos cuando vuelva.
      </Aviso>
    </div>
  );
}
