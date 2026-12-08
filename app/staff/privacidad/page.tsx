"use client";

import { useCallback, useEffect, useState } from "react";
import { CircleCheck, Clock, Lock, ShieldX, Trash2 } from "lucide-react";
import { Aviso } from "@/components/app/Aviso";
import { Boton } from "@/components/app/Boton";
import { AreaTexto, Selector } from "@/components/app/Campo";
import { Dialogo } from "@/components/app/Dialogo";
import { Insignia } from "@/components/app/Insignia";
import { AvisoError, Cargando, EncabezadoPagina, formatoFecha, Tarjeta, Vacio } from "@/components/app/Pagina";
import { StatCards, TONO_ICONO, type Stat } from "@/components/app/StatCards";
import { aErrorApi, type ErrorApi } from "@/lib/api";
import { pedir } from "@/lib/api/cliente";
import type { SolicitudParaAuditor } from "@/lib/privacidad";

// Dueño: Kenned. Solicitudes de derechos LOPDP (acceso, rectificación, eliminación) con
// plazo de 10 días. Solo auditor. Solo lee y escribe por la API.

const TIPO: Record<string, string> = { acceso: "Acceso", rectificacion: "Rectificación", eliminacion: "Eliminación" };
const ESTADO: Record<string, { texto: string; tono: "aviso" | "exito" | "neutro" | "error" }> = {
  pendiente: { texto: "Pendiente", tono: "aviso" },
  atendida: { texto: "Atendida", tono: "exito" },
  rechazada: { texto: "Rechazada", tono: "neutro" },
};

function Plazo({ s }: { s: SolicitudParaAuditor }) {
  if (s.estado !== "pendiente") return <span className="text-sm text-texto-suave">Resuelta {s.resueltaEn ? formatoFecha(s.resueltaEn) : ""}</span>;
  if (s.diasRestantes < 0) return <Insignia tono="error">Vencida hace {-s.diasRestantes} días</Insignia>;
  return <Insignia tono={s.diasRestantes <= 2 ? "error" : "info"}>Quedan {s.diasRestantes} días</Insignia>;
}

export default function PanelPrivacidad() {
  const [solicitudes, setSolicitudes] = useState<SolicitudParaAuditor[] | null>(null);
  const [error, setError] = useState<ErrorApi | null>(null);
  const [abierta, setAbierta] = useState<SolicitudParaAuditor | null>(null);
  const [decision, setDecision] = useState<"atendida" | "rechazada">("atendida");
  const [nota, setNota] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [errorResolver, setErrorResolver] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    try {
      setSolicitudes(await pedir<SolicitudParaAuditor[]>("GET", "/api/privacidad/solicitudes"));
      setError(null);
    } catch (e) {
      setError(aErrorApi(e));
    }
  }, []);

  useEffect(() => {
    let activo = true;
    pedir<SolicitudParaAuditor[]>("GET", "/api/privacidad/solicitudes")
      .then((r) => activo && setSolicitudes(r))
      .catch((e) => activo && setError(aErrorApi(e)));
    return () => {
      activo = false;
    };
  }, []);

  function abrir(s: SolicitudParaAuditor) {
    setAbierta(s);
    setDecision("atendida");
    setNota("");
    setErrorResolver(null);
  }

  async function resolver() {
    if (!abierta) return;
    setEnviando(true);
    setErrorResolver(null);
    try {
      const r = await pedir<{ borrados: { boveda: number; intentos: number } }>("POST", `/api/privacidad/solicitudes/${abierta.id}/resolver`, { decision, nota });
      setAviso(
        abierta.tipo === "eliminacion" && decision === "atendida"
          ? `Eliminación ejecutada: ${r.borrados.boveda} datos de la bóveda y ${r.borrados.intentos} intentos de antifraude. La bitácora no se tocó: sus eventos solo guardan referencias.`
          : "Solicitud resuelta. La respuesta al ciudadano se envía por correo (simulado).",
      );
      setAbierta(null);
      await cargar();
    } catch (e) {
      setErrorResolver(aErrorApi(e).message);
    } finally {
      setEnviando(false);
    }
  }

  const pendientes = solicitudes?.filter((s) => s.estado === "pendiente") ?? [];
  const stats: Stat[] = [
    { key: "pend", label: "Pendientes", value: pendientes.length, hint: "Plazo legal de 10 días", icon: Clock, tone: pendientes.length ? TONO_ICONO.amarillo : TONO_ICONO.celeste },
    { key: "venc", label: "Vencidas", value: pendientes.filter((s) => s.diasRestantes < 0).length, hint: "Fuera de plazo", icon: ShieldX, tone: TONO_ICONO.rojo },
    { key: "elim", label: "Eliminaciones", value: solicitudes?.filter((s) => s.tipo === "eliminacion").length ?? 0, hint: "Borran la bóveda, no la cadena", icon: Trash2 },
    { key: "res", label: "Resueltas", value: solicitudes?.filter((s) => s.estado !== "pendiente").length ?? 0, hint: "Atendidas o rechazadas", icon: CircleCheck, tone: TONO_ICONO.verde },
  ];

  return (
    <>
      <EncabezadoPagina
        titulo="Privacidad (LOPDP)"
        descripcion="Solicitudes de acceso, rectificación y eliminación. Verifica la identidad del titular antes de atenderlas: el formulario es público."
      />
      {aviso && (
        <div className="mb-4">
          <Aviso tono="exito">{aviso}</Aviso>
        </div>
      )}
      {error && <AvisoError error={error} reintentar={() => void cargar()} />}
      {!solicitudes && !error && <Cargando texto="Cargando solicitudes…" />}
      {solicitudes && (
        <div className="flex flex-col gap-6">
          <StatCards stats={stats} />
          <Tarjeta titulo="Solicitudes" icono={<Lock />}>
            {solicitudes.length === 0 ? (
              <Vacio titulo="Sin solicitudes">Cuando un ciudadano use el formulario de /privacidad, su solicitud aparecerá aquí.</Vacio>
            ) : (
              <ul className="divide-y divide-borde">
                {solicitudes.map((s) => (
                  <li key={s.id} className="flex flex-col gap-3 py-4 lg:flex-row lg:items-start lg:justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold">{TIPO[s.tipo] ?? s.tipo}</span>
                        <Insignia tono={ESTADO[s.estado]?.tono ?? "neutro"}>{ESTADO[s.estado]?.texto ?? s.estado}</Insignia>
                        <Plazo s={s} />
                      </div>
                      <p className="mt-1 text-sm">{s.detalle}</p>
                      <p className="mt-1 text-xs text-texto-suave">
                        {s.correo} · recibida {formatoFecha(s.creadaEn, true)} · vence {formatoFecha(s.venceEn)}
                      </p>
                      <p className="mt-1 text-xs text-texto-suave">
                        En la bóveda:{" "}
                        {Object.keys(s.datosEnBoveda).length
                          ? Object.entries(s.datosEnBoveda).map(([tipo, n]) => `${n} ${tipo}`).join(", ")
                          : "nada"}
                        {" · "}intentos de antifraude: {s.intentosAntifraude}
                      </p>
                      {s.resolucion && <p className="mt-1 text-xs">Resolución: {s.resolucion}</p>}
                    </div>
                    {s.estado === "pendiente" && (
                      <Boton variante={s.tipo === "eliminacion" ? "peligro" : "secundario"} onClick={() => abrir(s)}>
                        Resolver
                      </Boton>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Tarjeta>
        </div>
      )}

      <Dialogo
        abierto={Boolean(abierta)}
        titulo={`Resolver solicitud de ${abierta ? (TIPO[abierta.tipo] ?? abierta.tipo).toLowerCase() : ""}`}
        alCerrar={() => setAbierta(null)}
        pie={
          <>
            <Boton variante="contorno" onClick={() => setAbierta(null)}>
              Cancelar
            </Boton>
            <Boton
              variante={abierta?.tipo === "eliminacion" && decision === "atendida" ? "peligro" : "primario"}
              cargando={enviando}
              disabled={nota.trim().length < 5}
              onClick={() => void resolver()}
            >
              {abierta?.tipo === "eliminacion" && decision === "atendida" ? "Borrar datos" : "Guardar"}
            </Boton>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          {abierta?.tipo === "eliminacion" && decision === "atendida" && (
            <Aviso tono="aviso" titulo="Esto no se puede deshacer">
              Se borran de la bóveda los datos personales de esta persona y sus intentos de antifraude. La bitácora no se rompe: sus eventos solo guardan referencias.
              El registro vehicular no se toca, porque la ley exige conservarlo.
            </Aviso>
          )}
          <Selector etiqueta="Decisión" value={decision} onChange={(e) => setDecision(e.target.value as "atendida" | "rechazada")}>
            <option value="atendida">Atender</option>
            <option value="rechazada">Rechazar (identidad no verificada u otro motivo)</option>
          </Selector>
          <AreaTexto
            etiqueta="Nota de resolución"
            ayuda="Sin datos personales: queda en la bitácora."
            value={nota}
            onChange={(e) => setNota(e.target.value)}
            error={errorResolver ?? undefined}
          />
        </div>
      </Dialogo>
    </>
  );
}
