"use client";

import { useState } from "react";
import { Stamp, Search, RefreshCw, FileText, Unplug } from "lucide-react";
import { EncabezadoPagina, Tarjeta, Dato, AvisoError, Cargando } from "@/components/app/Pagina";
import { Aviso } from "@/components/app/Aviso";
import { Boton, BotonEnlace } from "@/components/app/Boton";
import { Campo } from "@/components/app/Campo";
import { EstadoInsignia } from "@/components/app/Insignia";
import { useNotificar } from "@/components/app/Notificaciones";
import { aErrorApi, api, type ErrorApi } from "@/lib/api";
import type { TramiteDetalle, Matricula } from "@/lib/contracts";

export default function VentanillaPage() {
  const [tramiteId, setTramiteId] = useState("");
  const [tokenQr, setTokenQr] = useState("");
  const [tramite, setTramite] = useState<TramiteDetalle | null>(null);
  const [matricula, setMatricula] = useState<Matricula | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<ErrorApi | null>(null);
  const notificar = useNotificar();

  async function buscar() {
    setCargando(true);
    setError(null);
    setMatricula(null);
    setTokenQr("");
    try {
      setTramite(await api.tramites.get(encodeURIComponent(tramiteId.trim())));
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
      const token = tramite.estado === "turno_reservado" ? tokenQr.trim() || undefined : undefined;
      const creada = await api.registro.cerrar(tramite.id, token);
      setMatricula(creada);
      setTokenQr("");
      setTramite(await api.tramites.get(tramite.id));
      notificar(`Cierre registrado: matrícula ${creada.numero}`, "exito");
    } catch (e) {
      const err = aErrorApi(e);
      // Con el legado caído el cierre no se pierde: queda en la cola de integración y el trámite
      // en cierre_solicitado. Se muestra como aviso, no como error.
      const actual = err.codigo === "SUIT_NO_DISPONIBLE" ? await api.tramites.get(tramite.id).catch(() => null) : null;
      if (actual?.estado === "cierre_solicitado") {
        setTokenQr("");
        setTramite(actual);
      } else {
        setError(err);
      }
    } finally {
      setCargando(false);
    }
  }

  async function actualizar() {
    if (!tramite) return;
    setCargando(true);
    setError(null);
    try {
      setTramite(await api.tramites.get(tramite.id));
    } catch (e) {
      setError(aErrorApi(e));
    } finally {
      setCargando(false);
    }
  }

  const documentoId = matricula?.id ?? tramite?.matriculaId ?? null;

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
              Solo se puede cerrar desde RTV aprobada o desde un turno reservado de ventanilla para vehículos exentos.
            </p>
            {tramite.estado === "turno_reservado" && (
              <div className="mb-4">
                <Campo
                  etiqueta="Token QR de ventanilla"
                  value={tokenQr}
                  onChange={(e) => setTokenQr(e.target.value)}
                  placeholder="Pega el token QR del turno"
                />
              </div>
            )}
            {tramite.estado === "cierre_solicitado" && (
              <Aviso
                tono="aviso"
                icono={<Unplug />}
                titulo="Cierre en cola"
                accion={
                  <Boton type="button" variante="contorno" onClick={() => void actualizar()} cargando={cargando}>
                    <RefreshCw /> Actualizar estado
                  </Boton>
                }
              >
                El registro nacional no respondió. El cierre quedó guardado y se completa solo cuando vuelva; no hace
                falta repetirlo.
              </Aviso>
            )}
            {/* Solo desde estos estados el cierre puede prosperar; en los demás daría TRANSICION_INVALIDA. */}
            {(tramite.estado === "rtv_aprobada" || tramite.estado === "turno_reservado") && (
              <Boton type="button" onClick={() => void cerrar()} cargando={cargando}>
                <Stamp /> Solicitar cierre
              </Boton>
            )}
            {matricula && (
              <div className="mt-5 rounded-lg border border-borde bg-superficie p-4">
                <Dato etiqueta="Matrícula" valor={matricula.numero} mono />
                <Dato etiqueta="Vigencia" valor={matricula.vigenteHasta} mono />
              </div>
            )}
            {documentoId && (
              <div className="mt-4">
                <BotonEnlace href={`/documentos/matricula/${documentoId}`} variante="contorno" className="w-full">
                  <FileText /> Ver documento de matrícula
                </BotonEnlace>
              </div>
            )}
          </Tarjeta>
        </div>
      )}
    </main>
  );
}
