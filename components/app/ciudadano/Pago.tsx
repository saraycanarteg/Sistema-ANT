"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { ArrowRight, CreditCard, Printer, ReceiptText, ShieldCheck } from "lucide-react";
import { Aviso } from "@/components/app/Aviso";
import { Boton, BotonEnlace } from "@/components/app/Boton";
import { CONCEPTO, usd } from "@/components/app/estados";
import { useNotificar } from "@/components/app/Notificaciones";
import { AvisoError, Cargando, Dato, EncabezadoPagina, formatoFecha, Tarjeta } from "@/components/app/Pagina";
import { aErrorApi, api, type ErrorApi } from "@/lib/api";
import { useCarga } from "@/lib/api/useCarga";
import type { Recibo } from "@/lib/contracts";

/** Orden de pago unificada (todas las entidades en una), pasarela simulada y recibo imprimible. */
export function Pago() {
  const { id } = useParams<{ id: string }>();
  const notificar = useNotificar();
  // Crear la orden es idempotente: si ya existe, la API devuelve la misma.
  const orden = useCarga(() => api.pagos.crearOrden(id), id);
  const [recibo, setRecibo] = useState<Recibo | null>(null);
  const [pagando, setPagando] = useState(false);
  const [error, setError] = useState<ErrorApi | null>(null);
  const o = orden.datos;

  async function pagar() {
    if (!o) return;
    setPagando(true);
    setError(null);
    try {
      setRecibo(await api.pagos.pagar(o.id));
      notificar("Pago verificado. Ya puedes reservar tu turno.", "exito", { etiqueta: "Reservar turno", href: `/tramite/${id}/turno` });
    } catch (e) {
      setError(aErrorApi(e));
    } finally {
      setPagando(false);
    }
  }

  // Una orden ya pagada vuelve a mostrar su recibo (pagar dos veces devuelve el mismo).
  const yaPagada = o?.estado === "pagada" && !recibo;

  return (
    <>
      <EncabezadoPagina
        titulo={recibo ? "Recibo de pago" : "Orden de pago"}
        descripcion="Una sola orden con todo lo que debes. El turno se habilita apenas se verifica el pago."
        migas={[{ etiqueta: "Mis trámites", href: "/tramites" }, { etiqueta: "Trámite", href: `/tramite/${id}` }, { etiqueta: "Pago" }]}
      />
      {orden.error && <AvisoError error={orden.error} reintentar={orden.recargar} />}
      {!o && !orden.error && <Cargando texto="Preparando tu orden…" />}
      {o && (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <Tarjeta titulo={`Orden ${o.id}`} icono={<ReceiptText aria-hidden className="text-celeste" />}>
            <table className="w-full text-sm">
              <thead>
                <tr className="table-head text-left">
                  <th className="px-3 py-2.5 font-medium">Concepto</th>
                  <th className="px-3 py-2.5 font-medium">Entidad</th>
                  <th className="px-3 py-2.5 text-right font-medium">Valor</th>
                </tr>
              </thead>
              <tbody>
                {o.items.map((i, n) => (
                  <tr key={`${i.concepto}-${n}`} className="border-b border-borde last:border-0">
                    <td className="px-3 py-2.5">
                      <p className="font-medium">{CONCEPTO[i.concepto]}</p>
                      <p className="text-xs text-texto-suave">{i.detalle}</p>
                    </td>
                    <td className="px-3 py-2.5 text-texto-suave">{i.entidad}</td>
                    <td className="px-3 py-2.5 text-right font-mono text-[13px] tabular-nums">{usd(i.valorUsd)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={2} className="border-t border-borde px-3 pt-4 font-semibold">
                    Total
                  </td>
                  <td className="border-t border-borde px-3 pt-4 text-right font-heading text-2xl tabular-nums">{usd(o.totalUsd)}</td>
                </tr>
              </tfoot>
            </table>
            <p className="mt-4 font-mono text-[11px] break-all text-texto-suave">Huella de la orden (SHA-256): {o.hash}</p>
          </Tarjeta>

          <div className="flex flex-col gap-5">
            {recibo || yaPagada ? (
              <Tarjeta titulo="Pago verificado" icono={<ShieldCheck aria-hidden className="text-verde" />}>
                <dl>
                  {recibo && <Dato etiqueta="Recibo" valor={recibo.id} mono />}
                  <Dato etiqueta="Total pagado" valor={usd(o.totalUsd)} />
                  {recibo && <Dato etiqueta="Fecha" valor={formatoFecha(recibo.pagadoEn, true)} />}
                </dl>
                <div className="no-imprimir mt-4 flex flex-col gap-2">
                  <BotonEnlace href={`/tramite/${id}/turno`}>
                    Reservar turno
                    <ArrowRight aria-hidden />
                  </BotonEnlace>
                  <Boton variante="contorno" onClick={() => window.print()}>
                    <Printer aria-hidden />
                    Imprimir recibo
                  </Boton>
                </div>
              </Tarjeta>
            ) : (
              <Tarjeta titulo="Pagar" icono={<CreditCard aria-hidden className="text-celeste" />}>
                <p className="text-texto-suave">
                  Pasarela simulada para la demo. En producción se paga con tarjeta, transferencia o en ventanilla
                  bancaria con el número de orden.
                </p>
                {error && (
                  <div className="mt-3">
                    <AvisoError error={error} />
                  </div>
                )}
                <Boton onClick={pagar} cargando={pagando} className="mt-4 w-full">
                  Pagar {usd(o.totalUsd)}
                </Boton>
              </Tarjeta>
            )}
            <Aviso tono="neutro" titulo="Sin intermediarios">
              La ANT nunca cobra por el turno ni lo vende. Si alguien te ofrece uno a cambio de dinero, repórtalo.
            </Aviso>
          </div>
        </div>
      )}
    </>
  );
}
