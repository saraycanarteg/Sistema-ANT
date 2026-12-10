"use client";

import { useState } from "react";
import { Inbox, Network, RefreshCw } from "lucide-react";
import { EncabezadoPagina, Tarjeta, Dato, AvisoError, Vacio, formatoFecha } from "@/components/app/Pagina";
import { Boton } from "@/components/app/Boton";
import { Insignia } from "@/components/app/Insignia";
import type { TonoEstado } from "@/components/app/estados";
import { aErrorApi, ErrorApi } from "@/lib/api";
import { pedir } from "@/lib/api/cliente";
import { useCarga } from "@/lib/api/useCarga";
import { useNotificar } from "@/components/app/Notificaciones";

interface EstadoIntegracion {
  legado: "arriba" | "caido";
  modo: "legado" | "directo";
  pendientes: number;
}

// Sin payload: puede llevar datos del titular.
interface ItemOutbox {
  id: string;
  tramiteId: string;
  operacion: string;
  estado: string;
  intentos: number;
  creadoEn: string;
}

const ESTADO_OUTBOX: Record<string, { texto: string; tono: TonoEstado }> = {
  pendiente: { texto: "Pendiente", tono: "aviso" },
  procesado: { texto: "Procesado", tono: "exito" },
  error: { texto: "Error", tono: "error" },
};

async function cargarIntegracion() {
  const [estado, outbox] = await Promise.all([
    pedir<EstadoIntegracion>("GET", "/api/integracion/estado"),
    pedir<{ items: ItemOutbox[] }>("GET", "/api/integracion/outbox"),
  ]);
  return { estado, items: [...outbox.items].reverse() };
}

export default function IntegracionPage() {
  const carga = useCarga(cargarIntegracion);
  const [procesando, setProcesando] = useState(false);
  const [errorAccion, setErrorAccion] = useState<ErrorApi | null>(null);
  const notificar = useNotificar();

  async function ejecutar(accion: () => Promise<unknown>, exito: string) {
    setProcesando(true);
    setErrorAccion(null);
    try {
      await accion();
      await carga.recargar();
      notificar(exito, "exito");
    } catch (e) {
      const err = aErrorApi(e);
      setErrorAccion(err);
      notificar(err.message, "error");
    } finally {
      setProcesando(false);
    }
  }

  const configurar = (caido: boolean) =>
    ejecutar(
      () => pedir("POST", "/api/integracion/legado", { caido }),
      caido ? "Legado marcado como caído" : "Legado disponible y cola procesada",
    );
  const procesar = () =>
    ejecutar(() => pedir("POST", "/api/integracion/procesar"), "Cola procesada");

  return (
    <main className="space-y-6">
      <EncabezadoPagina
        titulo="Integración registral"
        descripcion="Estado del registro nacional y operaciones pendientes."
        migas={[{ etiqueta: "Personal", href: "/staff" }, { etiqueta: "Integración" }]}
      />
      {(carga.error || errorAccion) && (
        <AvisoError error={(errorAccion ?? carga.error)!} reintentar={carga.recargar} />
      )}
      {carga.datos && (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="flex min-w-0 flex-col gap-6">
            <Tarjeta titulo="Estado actual" icono={<Network />}>
              <dl>
                <Dato etiqueta="Registro" valor={carga.datos.estado.legado === "arriba" ? "Disponible" : "Caído"} />
                <Dato etiqueta="Modo" valor={carga.datos.estado.modo === "legado" ? "SUIT legado" : "Registro directo"} />
                <Dato etiqueta="Pendientes" valor={String(carga.datos.estado.pendientes)} mono />
              </dl>
            </Tarjeta>
            <Tarjeta titulo="Cola de salida (outbox)" icono={<Inbox />}>
              {carga.datos.items.length === 0 ? (
                <Vacio titulo="Cola vacía">Los cierres que no lleguen al registro quedarán aquí hasta procesarse.</Vacio>
              ) : (
                <ul className="divide-y divide-borde">
                  {carga.datos.items.map((i) => {
                    const estado = ESTADO_OUTBOX[i.estado] ?? { texto: i.estado, tono: "neutro" as const };
                    return (
                      <li key={i.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                        <div className="min-w-0">
                          <p className="font-mono text-[13px]">{i.tramiteId}</p>
                          <p className="text-xs text-texto-suave">
                            {i.operacion} · {i.intentos} intento(s) · {formatoFecha(i.creadoEn, true)}
                          </p>
                        </div>
                        <Insignia tono={estado.tono}>{estado.texto}</Insignia>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Tarjeta>
          </div>
          <Tarjeta titulo="Contingencia">
            <div className="flex flex-col gap-3">
              <Boton type="button" cargando={procesando} onClick={() => void configurar(false)}>
                Marcar disponible
              </Boton>
              <Boton variante="peligro" type="button" cargando={procesando} onClick={() => void configurar(true)}>
                Simular caída
              </Boton>
              <Boton variante="contorno" type="button" cargando={procesando} onClick={() => void procesar()}>
                <RefreshCw /> Procesar cola
              </Boton>
            </div>
          </Tarjeta>
        </div>
      )}
    </main>
  );
}
