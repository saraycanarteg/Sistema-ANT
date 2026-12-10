"use client";

import { useState } from "react";
import { FileText, History, Search } from "lucide-react";
import { EncabezadoPagina, Tarjeta, Dato, AvisoError, Vacio } from "@/components/app/Pagina";
import { Boton, BotonEnlace } from "@/components/app/Boton";
import { Campo } from "@/components/app/Campo";
import { aErrorApi, ErrorApi } from "@/lib/api";
import type { Matricula } from "@/lib/contracts";

async function cargarHistorico(placa: string): Promise<{ items: Matricula[] }> {
  const res = await fetch(`/api/registro/historico/${encodeURIComponent(placa)}`);
  const datos = await res.json().catch(() => null);
  if (!res.ok) throw new ErrorApi(datos?.error?.codigo ?? "ERROR_INTERNO", datos?.error?.mensaje ?? "Error inesperado", res.status);
  return datos as { items: Matricula[] };
}

export default function HistoricoPage() {
  const [placa, setPlaca] = useState("");
  const [items, setItems] = useState<Matricula[]>([]);
  const [buscado, setBuscado] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<ErrorApi | null>(null);

  async function buscar() {
    setCargando(true);
    setError(null);
    setBuscado(true);
    try {
      const respuesta = await cargarHistorico(placa.trim().toUpperCase());
      setItems(respuesta.items);
    } catch (e) {
      setError(aErrorApi(e));
    } finally {
      setCargando(false);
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
            <BotonEnlace href={`/documentos/matricula/${matricula.id}`} variante="contorno">
              <FileText /> Documento
            </BotonEnlace>
          }
        >
          <dl>
            <Dato etiqueta="Placa" valor={matricula.placa} mono />
            <Dato etiqueta="Trámite" valor={matricula.tramiteId} mono />
            <Dato etiqueta="Vigencia" valor={matricula.vigenteHasta} mono />
            <Dato etiqueta="Estado" valor={matricula.estado} />
          </dl>
        </Tarjeta>
      ))}
    </main>
  );
}
