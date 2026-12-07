import { CLAVE_PERSONAL_DEMO, CIUDADANOS, OTP_DEMO, PERSONAL, VEHICULOS } from "@/lib/contracts/seed";

export interface CuentaDemo {
  identificador: string; // cédula o usuario
  descripcion: string;
  detalle: string;
}

const placasDe = (cedula: string) =>
  VEHICULOS.filter((v) => v.propietarioId === cedula || v.representanteCedula === cedula).map((v) => v.placa);

const CUENTAS: Record<"ciudadano" | "personal", CuentaDemo[]> = {
  ciudadano: CIUDADANOS.filter((c) => placasDe(c.cedula).length > 0).map((c) => ({
    identificador: c.cedula,
    descripcion: c.nombre,
    detalle: `${c.cedula} · ${placasDe(c.cedula).join(", ")}`,
  })),
  personal: PERSONAL.map((p) => ({ identificador: p.usuario ?? "", descripcion: p.nombre, detalle: p.usuario ?? "" })),
};

/** Atajo de la demo (CuentasDemo del hackathon): cada botón rellena el formulario. Datos ficticios. */
export function CuentasDemo({
  variante,
  alElegir,
  elegida,
}: {
  variante: "ciudadano" | "personal";
  alElegir: (c: CuentaDemo) => void;
  elegida: CuentaDemo | null;
}) {
  return (
    <details className="rounded-xl border border-dashed border-borde bg-superficie px-4">
      <summary className="cursor-pointer py-2.5 font-medium text-azul">Cuentas de demostración</summary>
      <div className="flex flex-col gap-3 pb-4">
        <p className="text-sm text-texto-suave">
          Datos ficticios. Código de verificación: <code className="font-mono text-texto">{OTP_DEMO}</code>
          {variante === "personal" && (
            <>
              {" "}· Contraseña: <code className="font-mono text-texto">{CLAVE_PERSONAL_DEMO}</code>
            </>
          )}
        </p>
        <ul className="flex flex-col gap-2">
          {CUENTAS[variante].map((c) => (
            <li key={c.identificador}>
              <button
                type="button"
                onClick={() => alElegir(c)}
                aria-pressed={elegida?.identificador === c.identificador}
                className="flex min-h-11 w-full flex-col items-start rounded-lg border border-borde bg-white px-3 py-2 text-left hover:border-azul hover:bg-azul-claro aria-pressed:border-azul aria-pressed:bg-azul-claro"
              >
                <span className="font-medium">{c.descripcion}</span>
                <span className="font-mono text-xs break-all text-texto-suave">{c.detalle}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </details>
  );
}
