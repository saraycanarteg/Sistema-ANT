"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { Aviso } from "@/components/app/Aviso";
import { Boton } from "@/components/app/Boton";
import { Campo, Selector } from "@/components/app/Campo";
import { useNotificar } from "@/components/app/Notificaciones";
import { AvisoError, EncabezadoPagina, Tarjeta } from "@/components/app/Pagina";
import { aErrorApi, api, type ErrorApi } from "@/lib/api";
import { CrearTramite, TIPOS_TRAMITE, type TipoTramite } from "@/lib/contracts";
import { TIPO_ETIQUETA } from "./MisTramites";

type Por = "placa" | "vin";

export function NuevoTramite() {
  const router = useRouter();
  const notificar = useNotificar();
  const [por, setPor] = useState<Por>("placa");
  const [valor, setValor] = useState("");
  const [tipo, setTipo] = useState<TipoTramite>("renovacion");
  const [errorCampo, setErrorCampo] = useState<string | undefined>();
  const [error, setError] = useState<ErrorApi | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const cuerpo = por === "placa" ? { placa: valor, tipo } : { vin: valor, tipo };
    const r = CrearTramite.safeParse(cuerpo);
    if (!r.success) {
      setErrorCampo(por === "placa" ? "Escribe la placa como ABC-1234." : "El VIN tiene 17 caracteres.");
      return;
    }
    setErrorCampo(undefined);
    setEnviando(true);
    try {
      const t = await api.tramites.crear(r.data);
      notificar(`Trámite de ${t.placa} listo. Consultamos lo que debes.`);
      router.push(`/tramite/${t.id}`);
    } catch (err) {
      setError(aErrorApi(err));
      setEnviando(false);
    }
  }

  return (
    <>
      <EncabezadoPagina
        titulo="Nuevo trámite"
        descripcion="Con la placa o el VIN consultamos al SRI, la ANT, tu municipio y la prefectura en un solo paso."
        migas={[{ etiqueta: "Mis trámites", href: "/tramites" }, { etiqueta: "Nuevo trámite" }]}
      />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <Tarjeta>
          <form onSubmit={enviar} noValidate className="flex max-w-lg flex-col gap-5">
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1.5 text-[13px] font-semibold">Identifica tu vehículo</legend>
              <div role="radiogroup" className="inline-flex w-fit gap-0.5 rounded-md bg-realce p-0.5">
                {(["placa", "vin"] as const).map((o) => (
                  <button
                    key={o}
                    type="button"
                    role="radio"
                    aria-checked={por === o}
                    onClick={() => {
                      setPor(o);
                      setValor("");
                      setErrorCampo(undefined);
                    }}
                    className="min-h-9 rounded px-3.5 text-sm font-semibold text-texto-suave hover:text-texto aria-checked:bg-white aria-checked:text-azul aria-checked:shadow-xs"
                  >
                    {o === "placa" ? "Placa" : "VIN (vehículo nuevo)"}
                  </button>
                ))}
              </div>
            </fieldset>
            <Campo
              etiqueta={por === "placa" ? "Placa" : "VIN"}
              ayuda={por === "placa" ? "Tres letras, guion y tres o cuatro números." : "Número de identificación del vehículo, 17 caracteres."}
              obligatorio
              value={valor}
              onChange={(e) => setValor(e.target.value.toUpperCase())}
              placeholder={por === "placa" ? "PDA-1005" : "9DEMOANT000000007"}
              maxLength={por === "placa" ? 8 : 17}
              error={errorCampo}
            />
            <Selector etiqueta="Tipo de trámite" value={tipo} onChange={(e) => setTipo(e.target.value as TipoTramite)}>
              {TIPOS_TRAMITE.map((t) => (
                <option key={t} value={t}>
                  {TIPO_ETIQUETA[t]}
                </option>
              ))}
            </Selector>
            {error && <AvisoError error={error} />}
            <Boton type="submit" cargando={enviando} className="w-fit">
              Consultar lo que debo
              <ArrowRight aria-hidden />
            </Boton>
          </form>
        </Tarjeta>
        <Aviso tono="neutro" titulo="Solo el titular o su representante">
          Validamos en el registro que seas el propietario, el representante autorizado de la empresa
          propietaria o que el vehículo esté en convenio con otro municipio.
        </Aviso>
      </div>
    </>
  );
}
