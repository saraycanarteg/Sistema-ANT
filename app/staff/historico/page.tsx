"use client";

import { useState } from "react";
import { Ban, FileText, History, Search } from "lucide-react";
import { EncabezadoPagina, Tarjeta, Dato, AvisoError, Vacio } from "@/components/app/Pagina";
import { Boton, BotonEnlace } from "@/components/app/Boton";
import { AreaTexto, Campo } from "@/components/app/Campo";
import { Dialogo } from "@/components/app/Dialogo";
import { Insignia } from "@/components/app/Insignia";
import { useNotificar } from "@/components/app/Notificaciones";
import { useSesion } from "@/components/app/SesionProvider";
import { aErrorApi, api, type ErrorApi } from "@/lib/api";
import type { Matricula } from "@/lib/contracts";

export default function HistoricoPage() {
  const { tieneRol } = useSesion();
  const notificar = useNotificar();
  const [placa, setPlaca] = useState("");
  const [items, setItems] = useState<Matricula[]>([]);
  const [buscado, setBuscado] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<ErrorApi | null>(null);
  const [porAnular, setPorAnular] = useState<Matricula | null>(null);
  const [motivo, setMotivo] = useState("");
  const [anulando, setAnulando] = useState(false);
  const [errorAnular, setErrorAnular] = useState<ErrorApi | null>(null);

  async function buscar() {
    setCargando(true);
    setError(null);
    setBuscado(true);
    try {
      const respuesta = await api.registro.historico(placa.trim().toUpperCase());
      setItems(respuesta.items);
    } catch (e) {
      setError(aErrorApi(e));
    } finally {
      setCargando(false);
    }
  }

  function abrirAnulacion(matricula: Matricula) {
    setPorAnular(matricula);
    setMotivo("");
    setErrorAnular(null);
  }

  async function anular() {
    if (!porAnular) return;
    setAnulando(true);
    setErrorAnular(null);
    try {
      const anulada = await api.registro.anular(porAnular.tramiteId, motivo.trim());
      setItems((actuales) => actuales.map((m) => (m.id === anulada.id ? anulada : m)));
      setPorAnular(null);
      notificar(`Matrícula ${anulada.numero} anulada.`);
    } catch (e) {
      setErrorAnular(aErrorApi(e));
    } finally {
      setAnulando(false);
    }
  }

  return (
    <main className="space-y-6">
      <EncabezadoPagina titulo="Consulta histórica" descripcion="Historial de matrículas emitidas por placa." migas={[{ etiqueta: "Personal", href: "/staff" }, { etiqueta: "Histórico" }]} />
      {error && <AvisoError error={error} />}
      <Tarjeta titulo="Buscar por placa" icono={<History />}>
        <form className="flex flex-col gap-3 sm:flex-row" onSubmit={(e) => { e.preventDefault(); void buscar(); }}>
          <Campo etiqueta="Placa" value={placa} onChange={(e) => setPlaca(e.target.value)} placeholder="ABC-1234" />
          <Boton type="submit" cargando={cargando}><Search /> Buscar</Boton>
        </form>
      </Tarjeta>

      {buscado && items.length === 0 && !error && (
        <Vacio titulo="Sin matrículas registradas" icono={<History />}>No existen registros para esta placa.</Vacio>
      )}

      {items.map((matricula) => (
        <Tarjeta
          key={matricula.id}
          titulo={matricula.numero}
          accion={
            <div className="flex flex-wrap gap-2">
              <BotonEnlace href={`/documentos/matricula/${matricula.id}`} variante="contorno">
                <FileText /> Documento
              </BotonEnlace>
              {tieneRol("supervisor") && matricula.estado === "vigente" && (
                <Boton variante="peligro" onClick={() => abrirAnulacion(matricula)}>
                  <Ban /> Anular
                </Boton>
              )}
            </div>
          }
        >
          <dl>
            <Dato etiqueta="Placa" valor={matricula.placa} mono />
            <Dato etiqueta="Trámite" valor={matricula.tramiteId} mono />
            <Dato etiqueta="Vigencia" valor={matricula.vigenteHasta} mono />
            <Dato etiqueta="Estado" valor={<Insignia tono={matricula.estado === "vigente" ? "exito" : "neutro"}>{matricula.estado === "vigente" ? "Vigente" : "Anulada"}</Insignia>} />
          </dl>
        </Tarjeta>
      ))}

      <Dialogo
        abierto={porAnular !== null}
        titulo={`Anular ${porAnular?.numero ?? "matrícula"}`}
        alCerrar={() => setPorAnular(null)}
        pie={
          <>
            <Boton variante="fantasma" onClick={() => setPorAnular(null)}>Cancelar</Boton>
            <Boton variante="peligro" cargando={anulando} disabled={motivo.trim().length < 10} onClick={() => void anular()}>
              <Ban /> Anular matrícula
            </Boton>
          </>
        }
      >
        <div className="space-y-4">
          <p className="text-sm text-texto-suave">
            Solo procede si el trámite tiene una excepción de <strong>anulación de matrícula</strong> vigente,
            aprobada por dos supervisores distintos de quien la pidió. Se registra en la bitácora.
          </p>
          {errorAnular && <AvisoError error={errorAnular} />}
          <AreaTexto
            etiqueta="Motivo"
            ayuda="Al menos 10 caracteres. Por ejemplo, el hallazgo de conciliación que lo origina."
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            rows={3}
          />
        </div>
      </Dialogo>
    </main>
  );
}
