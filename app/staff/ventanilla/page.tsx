"use client";

import { useState } from "react";
import { Stamp, Search, RefreshCw } from "lucide-react";
import { EncabezadoPagina, Tarjeta, Dato, AvisoError, Cargando } from "@/components/app/Pagina";
import { Boton } from "@/components/app/Boton";
import { Campo } from "@/components/app/Campo";
import { EstadoInsignia } from "@/components/app/Insignia";
import { useNotificar } from "@/components/app/Notificaciones";
import { aErrorApi, ErrorApi } from "@/lib/api";
import type { TramiteDetalle, Matricula } from "@/lib/contracts";

async function pedir<T>(ruta: string, metodo = "GET", cuerpo?: unknown): Promise<T> {
  const res = await fetch(ruta, {
    method: metodo,
    headers: cuerpo ? { "Content-Type": "application/json" } : undefined,
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
  });
  const datos = await res.json().catch(() => null);
  if (!res.ok) {
    const error = datos?.error;
    throw new ErrorApi(error?.codigo ?? "ERROR_INTERNO", error?.mensaje ?? "Error inesperado", res.status);
  }
  return datos as T;
}

export default function VentanillaPage() {
  const [tramiteId, setTramiteId] = useState("");
  const [tramite, setTramite] = useState<TramiteDetalle | null>(null);
  const [matricula, setMatricula] = useState<Matricula | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<ErrorApi | null>(null);
  const notificar = useNotificar();

  async function buscar() {
    setCargando(true);
    setError(null);
    setMatricula(null);
    try {
      setTramite(await pedir<TramiteDetalle>(`/api/tramites/${encodeURIComponent(tramiteId.trim())}`));
    } catch (e) {
      setError(aErrorApi(e));
    } finally {
      setCargando(false);
    }
  }

  async function cerrar() {
    if (!tramite) return;
    setCargando(true);
    setError(null);
    try {
      const creada = await pedir<Matricula>("/api/registro/cierre", "POST", { tramiteId: tramite.id });
      setMatricula(creada);
      setTramite(await pedir<TramiteDetalle>(`/api/tramites/${tramite.id}`));
      notificar(`Cierre registrado: matrícula ${creada.numero}`, "exito");
    } catch (e) {
      setError(aErrorApi(e));
    } finally {
      setCargando(false);
    }
  }

  return (
    <main className="space-y-6">
      <EncabezadoPagina
        titulo="Ventanilla"
        descripcion="Consulta un trámite aprobado y solicita el cierre registral."
        migas={[{ etiqueta: "Personal", href: "/staff" }, { etiqueta: "Ventanilla" }]}
        estado={tramite ? <EstadoInsignia estado={tramite.estado} /> : undefined}
      />

      {error && <AvisoError error={error} reintentar={tramiteId ? buscar : undefined} />}

      <Tarjeta titulo="Buscar trámite" icono={<Search />}>
        <form className="flex flex-col gap-3 sm:flex-row" onSubmit={(e) => { e.preventDefault(); void buscar(); }}>
          <Campo etiqueta="ID del trámite" value={tramiteId} onChange={(e) => setTramiteId(e.target.value)} placeholder="tramite-…" />
          <Boton type="submit" cargando={cargando}>
            <Search /> Buscar
          </Boton>
        </form>
      </Tarjeta>

      {cargando && !tramite && <Cargando texto="Consultando trámite…" />}

      {tramite && (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <Tarjeta titulo="Expediente" icono={<Stamp />}>
            <dl>
              <Dato etiqueta="Trámite" valor={tramite.id} mono />
              <Dato etiqueta="Placa" valor={tramite.placa} mono />
              <Dato etiqueta="Tipo" valor={tramite.tipo} />
              <Dato etiqueta="Municipio" valor={tramite.municipioId} />
              <Dato etiqueta="Estado" valor={<EstadoInsignia estado={tramite.estado} />} />
            </dl>
          </Tarjeta>

          <Tarjeta titulo="Acción" accion={<RefreshCw className="size-4 text-texto-suave" />}>
            <p className="mb-4 text-sm text-texto-suave">
              Solo se puede cerrar desde RTV aprobada o desde un turno reservado para vehículos exentos.
            </p>
            <Boton type="button" onClick={() => void cerrar()} cargando={cargando}>
              <Stamp /> Solicitar cierre
            </Boton>
            {matricula && (
              <div className="mt-5 rounded-lg border border-borde bg-superficie p-4">
                <Dato etiqueta="Matrícula" valor={matricula.numero} mono />
                <Dato etiqueta="Vigencia" valor={matricula.vigenteHasta} mono />
              </div>
            )}
          </Tarjeta>
        </div>
      )}
    </main>
  );
}
