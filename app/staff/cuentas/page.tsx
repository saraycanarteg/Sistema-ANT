"use client";

import { useState } from "react";
import { KeyRound, LogOut, ShieldOff, UserCheck, Users } from "lucide-react";
import { Boton } from "@/components/app/Boton";
import { AreaTexto } from "@/components/app/Campo";
import { Dialogo } from "@/components/app/Dialogo";
import { Insignia } from "@/components/app/Insignia";
import { useNotificar } from "@/components/app/Notificaciones";
import { AvisoError, Cargando, EncabezadoPagina, formatoFecha, Tarjeta, Vacio } from "@/components/app/Pagina";
import { useSesion } from "@/components/app/SesionProvider";
import { StatCards, TONO_ICONO, type Stat } from "@/components/app/StatCards";
import { aErrorApi } from "@/lib/api";
import { pedir } from "@/lib/api/cliente";
import { useCarga } from "@/lib/api/useCarga";

// Contención de cuentas del personal (plan de seguridad P0.4, playbook 1): cerrar todas las
// sesiones, suspender o reactivar. Solo supervisor; lee y escribe por /api/auth/usuarios.

interface CuentaPersonal {
  id: string;
  usuario: string;
  nombre: string;
  roles: string[];
  sedeId: string | null;
  activo: boolean;
  bloqueadoHasta: string | null;
  sesionesActivas: number;
}

type Accion = "revocar_sesiones" | "suspender" | "reactivar";

const ACCION: Record<Accion, { titulo: string; boton: string; exito: string }> = {
  revocar_sesiones: { titulo: "Cerrar todas las sesiones", boton: "Cerrar sesiones", exito: "Sesiones cerradas" },
  suspender: { titulo: "Suspender cuenta", boton: "Suspender", exito: "Cuenta suspendida y sesiones cerradas" },
  reactivar: { titulo: "Reactivar cuenta", boton: "Reactivar", exito: "Cuenta reactivada" },
};

const bloqueada = (c: CuentaPersonal) => Boolean(c.bloqueadoHasta && new Date(c.bloqueadoHasta) > new Date());

function EstadoCuenta({ c }: { c: CuentaPersonal }) {
  if (!c.activo) return <Insignia tono="error">Suspendida</Insignia>;
  if (bloqueada(c)) return <Insignia tono="aviso">Bloqueada hasta {formatoFecha(c.bloqueadoHasta!, true)}</Insignia>;
  return <Insignia tono="exito">Activa</Insignia>;
}

export default function CuentasPage() {
  const carga = useCarga(() => pedir<CuentaPersonal[]>("GET", "/api/auth/usuarios"));
  const { sesion } = useSesion();
  const notificar = useNotificar();
  const [pendiente, setPendiente] = useState<{ cuenta: CuentaPersonal; accion: Accion } | null>(null);
  const [motivo, setMotivo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [errorAccion, setErrorAccion] = useState<string | null>(null);

  function abrir(cuenta: CuentaPersonal, accion: Accion) {
    setPendiente({ cuenta, accion });
    setMotivo("");
    setErrorAccion(null);
  }

  async function confirmar() {
    if (!pendiente) return;
    setEnviando(true);
    setErrorAccion(null);
    try {
      const m = motivo.trim();
      await pedir("POST", `/api/auth/usuarios/${encodeURIComponent(pendiente.cuenta.id)}/revocar`, {
        accion: pendiente.accion,
        ...(m ? { motivo: m } : {}),
      });
      notificar(`${ACCION[pendiente.accion].exito}: ${pendiente.cuenta.usuario}`);
      setPendiente(null);
      await carga.recargar();
    } catch (e) {
      setErrorAccion(aErrorApi(e).message);
    } finally {
      setEnviando(false);
    }
  }

  const cuentas = carga.datos ?? [];
  const stats: Stat[] = [
    { key: "total", label: "Cuentas", value: cuentas.length, hint: "Personal con usuario", icon: Users },
    { key: "ses", label: "Sesiones activas", value: cuentas.reduce((n, c) => n + c.sesionesActivas, 0), hint: "Sin revocar ni vencer", icon: KeyRound },
    { key: "susp", label: "Suspendidas", value: cuentas.filter((c) => !c.activo).length, hint: "No pueden ingresar", icon: ShieldOff, tone: TONO_ICONO.rojo },
    { key: "bloq", label: "Bloqueadas", value: cuentas.filter(bloqueada).length, hint: "Por claves fallidas", icon: ShieldOff, tone: TONO_ICONO.amarillo },
  ];
  const motivoInvalido = motivo.trim().length > 0 && motivo.trim().length < 5;

  return (
    <>
      <EncabezadoPagina
        titulo="Cuentas del personal"
        descripcion="Contención ante una cuenta comprometida: cierra todas sus sesiones o suspéndela. Cada acción queda en la bitácora."
        migas={[{ etiqueta: "Personal", href: "/staff" }, { etiqueta: "Cuentas" }]}
      />
      {carga.error && <AvisoError error={carga.error} reintentar={() => void carga.recargar()} />}
      {!carga.datos && !carga.error && <Cargando texto="Cargando cuentas…" />}
      {carga.datos && (
        <div className="flex flex-col gap-6">
          <StatCards stats={stats} />
          <Tarjeta titulo="Cuentas" icono={<Users />}>
            {cuentas.length === 0 ? (
              <Vacio titulo="Sin cuentas de personal" />
            ) : (
              <ul className="divide-y divide-borde">
                {cuentas.map((c) => {
                  const propia = c.id === sesion?.usuarioId;
                  return (
                    <li key={c.id} className="flex flex-col gap-3 py-4 lg:flex-row lg:items-center lg:justify-between">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold">{c.nombre}</span>
                          <EstadoCuenta c={c} />
                          {propia && <Insignia tono="info">Tu cuenta</Insignia>}
                        </div>
                        <p className="mt-1 text-xs text-texto-suave">
                          <span className="font-mono">{c.usuario}</span> · {c.roles.join(", ")}
                          {c.sedeId ? ` · ${c.sedeId}` : ""} · {c.sesionesActivas} sesión(es) activa(s)
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Boton
                          variante="contorno"
                          type="button"
                          disabled={c.sesionesActivas === 0}
                          onClick={() => abrir(c, "revocar_sesiones")}
                        >
                          <LogOut /> Cerrar sesiones
                        </Boton>
                        {c.activo && !bloqueada(c) ? (
                          <Boton variante="peligro" type="button" disabled={propia} onClick={() => abrir(c, "suspender")}>
                            <ShieldOff /> Suspender
                          </Boton>
                        ) : (
                          <Boton variante="secundario" type="button" onClick={() => abrir(c, "reactivar")}>
                            <UserCheck /> Reactivar
                          </Boton>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Tarjeta>
        </div>
      )}
      <Dialogo
        abierto={pendiente !== null}
        titulo={pendiente ? `${ACCION[pendiente.accion].titulo}: ${pendiente.cuenta.usuario}` : ""}
        alCerrar={() => setPendiente(null)}
        pie={
          <>
            <Boton variante="fantasma" type="button" onClick={() => setPendiente(null)}>
              Cancelar
            </Boton>
            <Boton
              variante={pendiente?.accion === "reactivar" ? "primario" : "peligro"}
              type="button"
              cargando={enviando}
              disabled={motivoInvalido}
              onClick={() => void confirmar()}
            >
              {pendiente ? ACCION[pendiente.accion].boton : ""}
            </Boton>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <AreaTexto
            etiqueta="Motivo (opcional)"
            ayuda="Mínimo 5 caracteres. No escribas cédulas ni placas."
            error={motivoInvalido ? "Escribe al menos 5 caracteres o déjalo vacío" : errorAccion ?? undefined}
            maxLength={300}
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
          />
        </div>
      </Dialogo>
    </>
  );
}
