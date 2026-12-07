"use client";

import { useState } from "react";
import { Send } from "lucide-react";
import { Aviso } from "@/components/app/Aviso";
import { Boton } from "@/components/app/Boton";
import { AreaTexto, Campo, Selector } from "@/components/app/Campo";
import { AvisoError, EncabezadoPagina, formatoFecha, Tarjeta } from "@/components/app/Pagina";
import { aErrorApi, api, type ErrorApi } from "@/lib/api";
import { SolicitudDerechos, TIPOS_DERECHO, type SolicitudRegistrada } from "@/lib/contracts";

const DERECHO: Record<(typeof TIPOS_DERECHO)[number], string> = {
  acceso: "Acceso: saber qué datos míos tienen",
  rectificacion: "Rectificación: corregir un dato",
  eliminacion: "Eliminación: borrar mis datos cuando ya no se necesiten",
};

const TRATAMIENTO = [
  ["Para qué", "Matricular tu vehículo, asignar tu turno y emitir el documento de matrícula."],
  ["Qué datos", "Cédula, nombre, correo, placa y los valores que consultamos a cada entidad."],
  ["Con quién", "SRI, ANT, tu municipio, la prefectura y el centro de RTV, solo lo necesario para el trámite."],
  ["Cuánto tiempo", "Lo que exige la ley para el registro vehicular. La bitácora guarda tus datos cifrados, aparte."],
] as const;

type Errores = Partial<Record<keyof SolicitudDerechos, string>>;

/** Aviso de privacidad (LOPDP) y formulario de derechos, con plazo de respuesta de 10 días. */
export function Privacidad() {
  const [form, setForm] = useState<SolicitudDerechos>({ cedula: "", correo: "", tipo: "acceso", detalle: "" });
  const [errores, setErrores] = useState<Errores>({});
  const [error, setError] = useState<ErrorApi | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [registrada, setRegistrada] = useState<SolicitudRegistrada | null>(null);
  const cambiar = <K extends keyof SolicitudDerechos>(k: K, v: SolicitudDerechos[K]) => setForm((f) => ({ ...f, [k]: v }));

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const r = SolicitudDerechos.safeParse(form);
    if (!r.success) {
      setErrores(Object.fromEntries(r.error.issues.map((i) => [i.path[0], i.message])) as Errores);
      return;
    }
    setErrores({});
    setEnviando(true);
    try {
      setRegistrada(await api.privacidad.solicitar(r.data));
    } catch (err) {
      setError(aErrorApi(err));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <>
      <EncabezadoPagina
        titulo="Tus datos y tus derechos"
        descripcion="Cómo usamos tus datos personales (Ley Orgánica de Protección de Datos Personales) y cómo pedir acceso, corrección o eliminación."
      />
      <div className="grid gap-5 lg:grid-cols-2">
        <Tarjeta titulo="Tratamiento de tus datos" acento="azul">
          <dl className="flex flex-col gap-3">
            {TRATAMIENTO.map(([t, d]) => (
              <div key={t}>
                <dt className="font-mono text-[11px] tracking-wide text-texto-suave uppercase">{t}</dt>
                <dd>{d}</dd>
              </div>
            ))}
          </dl>
        </Tarjeta>
        <Tarjeta titulo="Ejercer un derecho" acento="verde">
          {registrada ? (
            <Aviso tono="exito" titulo={`Solicitud ${registrada.id} registrada`}>
              Te responderemos al correo indicado hasta el {formatoFecha(registrada.venceEn)}.
            </Aviso>
          ) : (
            <form onSubmit={enviar} noValidate className="flex flex-col gap-4">
              <Campo etiqueta="Cédula" obligatorio inputMode="numeric" maxLength={10} value={form.cedula} onChange={(e) => cambiar("cedula", e.target.value.replace(/\D/g, ""))} error={errores.cedula} />
              <Campo etiqueta="Correo para la respuesta" obligatorio type="email" value={form.correo} onChange={(e) => cambiar("correo", e.target.value)} error={errores.correo} />
              <Selector etiqueta="Qué quieres hacer" value={form.tipo} onChange={(e) => cambiar("tipo", e.target.value as SolicitudDerechos["tipo"])}>
                {TIPOS_DERECHO.map((t) => (
                  <option key={t} value={t}>
                    {DERECHO[t]}
                  </option>
                ))}
              </Selector>
              <AreaTexto etiqueta="Detalle" obligatorio value={form.detalle} onChange={(e) => cambiar("detalle", e.target.value)} error={errores.detalle} />
              {error && <AvisoError error={error} />}
              <Boton type="submit" cargando={enviando} className="w-fit">
                <Send aria-hidden />
                Enviar solicitud
              </Boton>
            </form>
          )}
        </Tarjeta>
      </div>
    </>
  );
}
