"use client";

import { useCallback, useEffect, useState } from "react";
import { BellRing, Link2, Link2Off, ListOrdered, Scale } from "lucide-react";
import { EncabezadoPagina, AvisoError, Cargando } from "@/components/app/Pagina";
import { StatCards, TONO_ICONO, type Stat } from "@/components/app/StatCards";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { aErrorApi, type ErrorApi } from "@/lib/api";
import { pedir } from "@/lib/api/cliente";
import { Alertas } from "./_partes/Alertas";
import { Cadena } from "./_partes/Cadena";
import { Conciliacion } from "./_partes/Conciliacion";
import { Linea } from "./_partes/Linea";
import type { RespuestaAlertas, Verificacion } from "./_partes/tipos";

// Dueño: Kenned. Panel de auditoría: estado de la cadena, línea de tiempo por trámite,
// alertas de antifraude y conciliación diaria. Solo lee la API.
const HOY = process.env.NEXT_PUBLIC_DEMO_FECHA ?? new Date().toISOString().slice(0, 10);

export default function PanelAuditoria() {
  const [v, setV] = useState<Verificacion | null>(null);
  const [alertas, setAlertas] = useState<RespuestaAlertas | null>(null);
  const [error, setError] = useState<ErrorApi | null>(null);

  const cargar = useCallback(async () => {
    try {
      const [ver, al] = await Promise.all([
        pedir<Verificacion>("GET", "/api/auditoria/verificar"),
        pedir<RespuestaAlertas>("GET", "/api/auditoria/alertas"),
      ]);
      setV(ver);
      setAlertas(al);
      setError(null);
    } catch (e) {
      setError(aErrorApi(e));
    }
  }, []);

  useEffect(() => {
    let activo = true;
    Promise.all([pedir<Verificacion>("GET", "/api/auditoria/verificar"), pedir<RespuestaAlertas>("GET", "/api/auditoria/alertas")])
      .then(([ver, al]) => {
        if (!activo) return;
        setV(ver);
        setAlertas(al);
      })
      .catch((e) => activo && setError(aErrorApi(e)));
    return () => {
      activo = false;
    };
  }, []);

  const pendientes = alertas?.alertas.filter((a) => !a.revisada).length ?? 0;
  const stats: Stat[] = v
    ? [
        { key: "cadena", label: "Cadena", value: v.integra ? "Íntegra" : "Rota", hint: v.integra ? "Todos los hashes coinciden" : `Se rompe en el evento ${v.rotaEn}`, icon: v.integra ? Link2 : Link2Off, tone: v.integra ? TONO_ICONO.verde : TONO_ICONO.rojo },
        { key: "eventos", label: "Eventos", value: v.total, hint: "En la bitácora encadenada", icon: ListOrdered },
        { key: "alertas", label: "Alertas pendientes", value: pendientes, hint: "Esperan revisión humana", icon: BellRing, tone: pendientes ? TONO_ICONO.amarillo : TONO_ICONO.celeste },
        { key: "fallidos", label: "Eventos fallidos", value: v.emitFallidos, hint: "Desde que arrancó el servidor", icon: Scale, tone: v.emitFallidos ? TONO_ICONO.amarillo : TONO_ICONO.celeste },
      ]
    : [];

  return (
    <>
      <EncabezadoPagina
        titulo="Auditoría"
        descripcion="Bitácora encadenada con SHA-256, alertas de antifraude y conciliación diaria de turnos, RTV, pagos y matrículas."
      />
      {error && <AvisoError error={error} reintentar={() => void cargar()} />}
      {!v && !error && <Cargando texto="Verificando la cadena…" />}
      {v && (
        <div className="flex flex-col gap-6">
          <StatCards stats={stats} />
          <Tabs defaultValue="cadena">
            <TabsList>
              <TabsTrigger value="cadena">Cadena</TabsTrigger>
              <TabsTrigger value="linea">Línea de tiempo</TabsTrigger>
              <TabsTrigger value="alertas">Alertas{pendientes ? ` (${pendientes})` : ""}</TabsTrigger>
              <TabsTrigger value="conciliacion">Conciliación</TabsTrigger>
            </TabsList>
            <TabsContent value="cadena" className="mt-4">
              <Cadena v={v} recargar={cargar} />
            </TabsContent>
            <TabsContent value="linea" className="mt-4">
              <Linea />
            </TabsContent>
            <TabsContent value="alertas" className="mt-4">
              <Alertas datos={alertas} recargar={cargar} />
            </TabsContent>
            <TabsContent value="conciliacion" className="mt-4">
              <Conciliacion fechaInicial={HOY} />
            </TabsContent>
          </Tabs>
        </div>
      )}
    </>
  );
}
