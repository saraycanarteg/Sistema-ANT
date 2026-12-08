"use client";

import { useState } from "react";
import { Network, RefreshCw } from "lucide-react";
import { EncabezadoPagina, Tarjeta, Dato, AvisoError } from "@/components/app/Pagina";
import { Boton } from "@/components/app/Boton";
import { useCarga } from "@/lib/api/useCarga";
import { useNotificar } from "@/components/app/Notificaciones";

interface EstadoIntegracion {
  legado: "arriba" | "caido";
  modo: "legado" | "directo";
  pendientes: number;
}

async function estadoIntegracion(): Promise<EstadoIntegracion> {
  const res = await fetch("/api/integracion/estado");
  if (!res.ok) throw new Error("No se pudo consultar la integración");
  return res.json();
}

export default function IntegracionPage() {
  const carga = useCarga(estadoIntegracion);
  const [procesando, setProcesando] = useState(false);
  const notificar = useNotificar();

  async function configurar(caido: boolean) {
    setProcesando(true);
    try {
      await fetch("/api/integracion/legado", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ caido }),
      });
      await carga.recargar();
      notificar("Integración actualizada", "exito");
    } finally {
      setProcesando(false);
    }
  }

  async function procesar() {
    setProcesando(true);
    try {
      await fetch("/api/integracion/procesar", { method: "POST" });
      await carga.recargar();
      notificar("Cola procesada", "exito");
    } finally {
      setProcesando(false);
    }
  }

  return (
    <main className="space-y-6">
      <EncabezadoPagina titulo="Integración registral" descripcion="Estado del registro nacional y operaciones pendientes." migas={[{ etiqueta: "Personal", href: "/staff" }, { etiqueta: "Integración" }]} />
      {carga.error && <AvisoError error={carga.error} reintentar={carga.recargar} />}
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
              <Boton type="button" cargando={procesando} onClick={() => void configurar(false)}>Marcar disponible</Boton>
              <Boton variante="peligro" type="button" cargando={procesando} onClick={() => void configurar(true)}>Simular caída</Boton>
              <Boton variante="contorno" type="button" cargando={procesando} onClick={() => void procesar()}><RefreshCw /> Procesar cola</Boton>
            </div>
          </Tarjeta>
        </div>
      )}
    </main>
  );
}
