"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, KeyRound, Lock, LogOut } from "lucide-react";
import { Boton } from "@/components/app/Boton";
import { useNotificar } from "@/components/app/Notificaciones";
import { AvisoError } from "@/components/app/Pagina";
import { inicioDe, useSesion } from "@/components/app/SesionProvider";
import { aErrorApi, api, type ErrorApi } from "@/lib/api";
import { CampoAcceso } from "./CampoAcceso";
import { EncabezadoAcceso } from "./EncabezadoAcceso";

// Mismo mínimo que la política de lib/identity/clave.ts; el resto de reglas las valida el servidor.
const LONGITUD_MINIMA = 12;

/**
 * Cambio de contraseña obligatorio del personal con clave sembrada o reactivada. El proxy manda
 * aquí (/staff/ingresar?cambiar-clave=1) cualquier página de personal hasta que se cambie.
 */
export function FormularioCambioClave() {
  const { establecer, salir } = useSesion();
  const router = useRouter();
  const notificar = useNotificar();
  const [claveActual, setClaveActual] = useState("");
  const [claveNueva, setClaveNueva] = useState("");
  const [confirmacion, setConfirmacion] = useState("");
  const [errorCampo, setErrorCampo] = useState<{ nueva?: string; confirmacion?: string }>({});
  const [error, setError] = useState<ErrorApi | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const fallas: typeof errorCampo = {};
    if (claveNueva.length < LONGITUD_MINIMA) fallas.nueva = `Usa al menos ${LONGITUD_MINIMA} caracteres.`;
    else if (claveNueva === claveActual) fallas.nueva = "La nueva contraseña debe ser distinta de la actual.";
    if (confirmacion !== claveNueva) fallas.confirmacion = "Las dos contraseñas no coinciden.";
    setErrorCampo(fallas);
    if (!claveActual || fallas.nueva || fallas.confirmacion) return;

    setEnviando(true);
    try {
      const sesion = await api.auth.cambiarClave({ claveActual, claveNueva });
      establecer(sesion);
      notificar("Contraseña actualizada. Se cerraron tus otras sesiones.");
      const siguiente = new URLSearchParams(window.location.search).get("next");
      router.replace(siguiente?.startsWith("/staff/") ? siguiente : inicioDe(sesion));
    } catch (err) {
      setError(aErrorApi(err));
      setEnviando(false);
    }
  }

  return (
    <form onSubmit={enviar} noValidate className="flex flex-col gap-5">
      <EncabezadoAcceso
        etiqueta="Antes de continuar"
        titulo="Cambia tu contraseña"
        descripcion="Tu contraseña es la inicial asignada a tu cuenta. Elige una nueva para poder operar."
      />
      {error && <AvisoError error={error} />}
      <CampoAcceso
        etiqueta="Contraseña actual"
        icono={Lock}
        name="clave-actual"
        type="password"
        autoComplete="current-password"
        required
        autoFocus
        value={claveActual}
        onChange={(e) => setClaveActual(e.target.value)}
      />
      <CampoAcceso
        etiqueta="Contraseña nueva"
        icono={KeyRound}
        name="clave-nueva"
        type="password"
        autoComplete="new-password"
        required
        ayuda={`Al menos ${LONGITUD_MINIMA} caracteres, con 3 de estos: minúsculas, mayúsculas, números y símbolos. Sin tu usuario, nombre ni cédula.`}
        value={claveNueva}
        onChange={(e) => setClaveNueva(e.target.value)}
        error={errorCampo.nueva}
      />
      <CampoAcceso
        etiqueta="Repite la contraseña nueva"
        icono={KeyRound}
        name="clave-confirmacion"
        type="password"
        autoComplete="new-password"
        required
        value={confirmacion}
        onChange={(e) => setConfirmacion(e.target.value)}
        error={errorCampo.confirmacion}
      />
      <Boton type="submit" cargando={enviando} className="h-11">
        Guardar y continuar
        <ArrowRight aria-hidden />
      </Boton>
      <Boton type="button" variante="fantasma" onClick={() => salir()}>
        <LogOut aria-hidden />
        Salir
      </Boton>
    </form>
  );
}
