"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, IdCard, Lock, UserRound } from "lucide-react";
import { Boton } from "@/components/app/Boton";
import { useNotificar } from "@/components/app/Notificaciones";
import { AvisoError } from "@/components/app/Pagina";
import { inicioDe, useSesion } from "@/components/app/SesionProvider";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { aErrorApi, api, type ErrorApi } from "@/lib/api";
import { CLAVE_PERSONAL_DEMO, OTP_DEMO } from "@/lib/contracts/seed";
import { CampoAcceso } from "./CampoAcceso";
import { CuentasDemo, type CuentaDemo } from "./CuentasDemo";
import { EncabezadoAcceso } from "./EncabezadoAcceso";

type Paso = "datos" | "codigo";

/**
 * Ingreso en dos pasos (FormularioLogin del hackathon): ciudadano con cédula y personal con usuario
 * y contraseña; después, el código de un solo uso de 6 dígitos.
 */
export function FormularioIngreso({ variante }: { variante: "ciudadano" | "personal" }) {
  const { establecer } = useSesion();
  const router = useRouter();
  const notificar = useNotificar();
  const [paso, setPaso] = useState<Paso>("datos");
  const [identificador, setIdentificador] = useState("");
  const [clave, setClave] = useState("");
  const [codigo, setCodigo] = useState("");
  const [destino, setDestino] = useState("");
  const [errorCampo, setErrorCampo] = useState<string | undefined>();
  const [error, setError] = useState<ErrorApi | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [cuentaDemo, setCuentaDemo] = useState<CuentaDemo | null>(null);
  const ciudadano = variante === "ciudadano";

  async function enviarDatos(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    if (ciudadano && !/^\d{10}$/.test(identificador)) {
      setErrorCampo("La cédula tiene 10 dígitos, sin guiones.");
      return;
    }
    if (!ciudadano && (!identificador || !clave)) {
      setErrorCampo("Ingresa tu usuario y tu contraseña.");
      return;
    }
    setErrorCampo(undefined);
    setEnviando(true);
    try {
      const r = await api.auth.solicitarOtp(ciudadano ? { cedula: identificador } : { usuario: identificador, clave });
      setDestino(r.destino);
      setCodigo("");
      setPaso("codigo");
    } catch (err) {
      setError(aErrorApi(err));
    } finally {
      setEnviando(false);
    }
  }

  async function enviarCodigo(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    if (!/^\d{6}$/.test(codigo)) {
      setErrorCampo("Ingresa los 6 dígitos del código.");
      return;
    }
    setErrorCampo(undefined);
    setEnviando(true);
    try {
      const sesion = await api.auth.verificar({ identificador, codigo });
      establecer(sesion);
      notificar(`Bienvenido, ${sesion.nombre}.`);
      // El proxy manda a /staff/ingresar?next=/staff/rtv: al ingresar se vuelve a esa página.
      const siguiente = new URLSearchParams(window.location.search).get("next");
      router.push(!ciudadano && siguiente?.startsWith("/staff/") ? siguiente : inicioDe(sesion));
    } catch (err) {
      setError(aErrorApi(err));
      setCodigo("");
      setEnviando(false);
    }
  }

  function usarCuentaDemo(c: CuentaDemo) {
    setIdentificador(c.identificador);
    if (!ciudadano) setClave(CLAVE_PERSONAL_DEMO);
    setErrorCampo(undefined);
    setError(null);
    setCuentaDemo(c);
  }

  if (paso === "codigo") {
    return (
      <form onSubmit={enviarCodigo} noValidate className="flex flex-col gap-5">
        <EncabezadoAcceso
          etiqueta="Paso 2 de 2"
          titulo="Ingresa el código"
          descripcion={
            <>
              Te enviamos un código de 6 dígitos a {destino}. Vence en 5 minutos.
              <span className="mt-1 block font-mono text-xs">Demo: {OTP_DEMO}</span>
            </>
          }
        />
        {error && <AvisoError error={error} />}
        <div className="flex flex-col gap-2">
          <InputOTP
            maxLength={6}
            value={codigo}
            onChange={setCodigo}
            autoFocus
            aria-label="Código de verificación"
            aria-invalid={Boolean(errorCampo) || undefined}
            inputMode="numeric"
            autoComplete="one-time-code"
          >
            <InputOTPGroup>
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <InputOTPSlot key={i} index={i} className="size-12 font-mono text-lg" />
              ))}
            </InputOTPGroup>
          </InputOTP>
          {errorCampo && <p className="text-xs font-medium text-destructive">{errorCampo}</p>}
        </div>
        <Boton type="submit" cargando={enviando} className="h-11">
          Ingresar
          <ArrowRight aria-hidden />
        </Boton>
        <Boton type="button" variante="fantasma" onClick={() => setPaso("datos")}>
          <ArrowLeft aria-hidden />
          Cambiar {ciudadano ? "cédula" : "usuario"}
        </Boton>
      </form>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <form onSubmit={enviarDatos} noValidate className="flex flex-col gap-5">
        <EncabezadoAcceso
          etiqueta={ciudadano ? "Matriculación vehicular" : "Personal de atención y control"}
          titulo={ciudadano ? "Ingresa con tu cédula" : "Ingreso del personal"}
          descripcion={
            ciudadano
              ? "Te enviaremos un código de un solo uso. No necesitas crear una cuenta ni recordar contraseñas."
              : "Usuario y contraseña, y después el código de verificación (obligatorio para el personal)."
          }
        />
        {error && <AvisoError error={error} />}
        {ciudadano ? (
          <CampoAcceso
            etiqueta="Cédula"
            icono={IdCard}
            name="cedula"
            inputMode="numeric"
            autoComplete="off"
            maxLength={10}
            placeholder="1700000019"
            required
            value={identificador}
            onChange={(e) => setIdentificador(e.target.value.replace(/\D/g, ""))}
            error={errorCampo}
          />
        ) : (
          <>
            <CampoAcceso
              etiqueta="Usuario"
              icono={UserRound}
              name="usuario"
              autoComplete="username"
              required
              value={identificador}
              onChange={(e) => setIdentificador(e.target.value.trim())}
            />
            <CampoAcceso
              etiqueta="Contraseña"
              icono={Lock}
              name="clave"
              type="password"
              autoComplete="current-password"
              required
              value={clave}
              onChange={(e) => setClave(e.target.value)}
              error={errorCampo}
            />
          </>
        )}
        <Boton type="submit" cargando={enviando} className="h-11">
          Enviar código
          <ArrowRight aria-hidden />
        </Boton>
      </form>
      <CuentasDemo variante={variante} alElegir={usarCuentaDemo} elegida={cuentaDemo} />
    </div>
  );
}
