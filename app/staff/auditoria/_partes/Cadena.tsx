"use client";

import { useState } from "react";
import { Download, Link2, Link2Off, RefreshCw, ShieldAlert, ShieldCheck } from "lucide-react";
import { Aviso } from "@/components/app/Aviso";
import { Boton } from "@/components/app/Boton";
import { Dialogo } from "@/components/app/Dialogo";
import { Dato, formatoFecha, Tarjeta } from "@/components/app/Pagina";
import { aErrorApi, type ErrorApi } from "@/lib/api";
import { pedir } from "@/lib/api/cliente";
import { corto, type Verificacion } from "./tipos";

// El botón de demo solo aparece con la bandera de demo (la ruta igual lo exige en el servidor).
const DEMO = Boolean(process.env.NEXT_PUBLIC_DEMO_FECHA);

export function Cadena({ v, recargar }: { v: Verificacion | null; recargar: () => Promise<void> }) {
  const [confirmar, setConfirmar] = useState(false);
  const [alterando, setAlterando] = useState(false);
  const [resultado, setResultado] = useState<{ bloqueado: boolean; mensaje: string } | null>(null);
  const [error, setError] = useState<ErrorApi | null>(null);

  async function alterar() {
    setAlterando(true);
    setError(null);
    try {
      const r = await pedir<{ bloqueado: boolean; mensaje: string }>("POST", "/api/auditoria/demo/alterar", {});
      setResultado({ bloqueado: r.bloqueado, mensaje: r.mensaje });
      await recargar();
    } catch (e) {
      setError(aErrorApi(e));
    } finally {
      setAlterando(false);
      setConfirmar(false);
    }
  }

  if (!v) return null;
  return (
    <div className="flex flex-col gap-4">
      {v.integra ? (
        <Aviso tono="exito" titulo="La cadena está íntegra" icono={<Link2 />}>
          Se recalcularon los {v.total} hashes y cada evento apunta al anterior. Ningún evento fue alterado, borrado ni insertado en medio.
        </Aviso>
      ) : (
        <Aviso tono="error" titulo={`La cadena se rompe en el evento ${v.rotaEn}`} icono={<Link2Off />}>
          {v.motivo}. Todo lo anterior a ese evento sigue verificado; desde ahí, la historia no es confiable.
        </Aviso>
      )}
      {v.emitFallidos > 0 && (
        <Aviso tono="aviso" titulo={`${v.emitFallidos} eventos no se pudieron registrar`}>
          Desde que arrancó el servidor{v.ultimoFalloEn ? ` (último: ${formatoFecha(v.ultimoFalloEn, true)})` : ""}. Revisa la conexión con la base.
        </Aviso>
      )}

      <Tarjeta
        titulo="Cabeza de la cadena"
        icono={<Link2 />}
        accion={
          <div className="flex flex-wrap gap-2">
            <Boton variante="contorno" onClick={() => void recargar()}>
              <RefreshCw /> Verificar de nuevo
            </Boton>
            <a href="/api/auditoria/exportar" className="inline-flex min-h-10 items-center gap-2 rounded-md border border-borde bg-white px-3 text-sm font-semibold hover:bg-superficie [&_svg]:size-4">
              <Download /> Exportar JSON
            </a>
          </div>
        }
      >
        <dl className="grid gap-4 sm:grid-cols-3">
          <Dato etiqueta="Eventos" valor={v.total} />
          <Dato etiqueta="Último evento" valor={v.cabeza?.seq ?? "—"} />
          <Dato etiqueta="Hash de la cabeza" valor={v.cabeza ? corto(v.cabeza.hash) : "—"} mono />
        </dl>
        <p className="mt-4 text-sm text-texto-suave">
          Guarda el hash de la cabeza fuera del sistema (por ejemplo, en un acta). Con él, un tercero detecta incluso que alguien borró eventos del final:{" "}
          <code className="rounded bg-realce px-1">node lib/audit/verificador-externo.mjs bitacora.json &lt;hash&gt;</code>
        </p>
      </Tarjeta>

      {DEMO && (
        <Tarjeta titulo="Demo: alguien toma el servidor e intenta alterar la bitácora" icono={<ShieldAlert />}>
          <p className="text-sm text-texto-suave">
            La app intenta apagar el trigger de solo inserción, cambiar un evento y volver a encenderlo. Como entra a la base con un rol mínimo, que no es dueño de las
            tablas, PostgreSQL lo rechaza y el intento queda registrado. Solo un DBA con la clave del dueño podría hacerlo{" "}
            (<code className="rounded bg-realce px-1">pnpm db:alterar-bitacora</code>) y, aun así, la verificación de la cadena lo descubre. Para volver a una cadena
            limpia: <code className="rounded bg-realce px-1">pnpm db:reset</code>.
          </p>
          {resultado && (
            <div className="mt-3">
              <Aviso
                tono={resultado.bloqueado ? "exito" : "error"}
                titulo={resultado.bloqueado ? "La base bloqueó la alteración" : "La app pudo alterar la bitácora"}
                icono={resultado.bloqueado ? <ShieldCheck /> : <ShieldAlert />}
              >
                {resultado.mensaje}
              </Aviso>
            </div>
          )}
          {error && <p className="mt-3 text-sm font-semibold text-rojo">{error.message}</p>}
          <Boton variante="peligro" className="mt-4" onClick={() => setConfirmar(true)}>
            <ShieldAlert /> Intentar alterar como la app
          </Boton>
        </Tarjeta>
      )}

      <Dialogo
        abierto={confirmar}
        titulo="¿Intentar alterar la bitácora?"
        alCerrar={() => setConfirmar(false)}
        pie={
          <>
            <Boton variante="contorno" onClick={() => setConfirmar(false)}>
              Cancelar
            </Boton>
            <Boton variante="peligro" cargando={alterando} onClick={() => void alterar()}>
              Sí, intentarlo
            </Boton>
          </>
        }
      >
        <p className="text-sm">
          La app intentará apagar el trigger y cambiar el actor de un evento del medio de la cadena. Con el rol mínimo la base lo rechaza y el intento queda en la
          bitácora como un evento nuevo.
        </p>
      </Dialogo>
    </div>
  );
}
