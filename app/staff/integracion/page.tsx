"use client";

import { useState } from "react";
import { Network, RefreshCw } from "lucide-react";
import { EncabezadoPagina, Tarjeta, Dato, AvisoError } from "@/components/app/Pagina";
import { Boton } from "@/components/app/Boton";
import { aErrorApi, ErrorApi } from "@/lib/api";
import { useCarga } from "@/lib/api/useCarga";
import { useNotificar } from "@/components/app/Notificaciones";

interface EstadoIntegracion {
  legado: "arriba" | "caido";
  modo: "legado" | "directo";
  pendientes: number;
}

async function pedirJson<T>(ruta: string, init?: RequestInit): Promise<T> {
  const res = await fetch(ruta, init);
  const datos = await res.json().catch(() => null);
  if (!res.ok) {
    const error = datos?.error;
    throw new ErrorApi(error?.codigo ?? "ERROR_INTERNO", error?.mensaje ?? "No se pudo completar la operación", res.status);
  }
  return datos as T;
}

export default function IntegracionPage() {
  const carga = useCarga(() => pedirJson<EstadoIntegracion>("/api/integracion/estado"));
  const [procesando, setProcesando] = useState(false);
  const [errorAccion, setErrorAccion] = useState<ErrorApi | null>(null);
  const notificar = useNotificar();

  async function configurar(caido: boolean) {
    setProcesando(true);
    setErrorAccion(null);
    try {
      await pedirJson<EstadoIntegracion>("/api/integracion/legado", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ caido }),
      });
      await carga.recargar();
      notificar(
        caido ? "Legado marcado como caído" : "Legado disponible y cola procesada",
        "exito",
      );
    } catch (e) {
      setErrorAccion(aErrorApi(e));
    } finally {
      setProcesando(false);
    }
  }

  async function procesar() {
    setProcesando(true);
    setErrorAccion(null);
    try {
      const res = await pedirJson<{ procesados: number }>("/api/integracion/procesar", {
        method: "POST",
      });
      await carga.recargar();
      notificar(`Cola procesada (${res.procesados} pendientes completados)`, "exito");
    } catch (e) {
      setErrorAccion(aErrorApi(e));
    } finally {
      setProcesando(false);
    }
  }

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
          <Tarjeta titulo="Estado actual" icono={<Network />}>
            <dl>
              <Dato etiqueta="Registro" valor={carga.datos.legado === "arriba" ? "Disponible" : "Caído"} />
              <Dato etiqueta="Modo" valor={carga.datos.modo === "legado" ? "SUIT legado" : "Registro directo"} />
              <Dato etiqueta="Pendientes" valor={String(carga.datos.pendientes)} mono />
            </dl>
          </Tarjeta>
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
