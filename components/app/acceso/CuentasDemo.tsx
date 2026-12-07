import { ChevronRight } from "lucide-react";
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

/** Atajo de la demo: cada fila rellena el formulario. Datos ficticios. */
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
    <details className="group rounded-lg border border-borde">
      <summary className="flex min-h-10 cursor-pointer list-none items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-texto-suave hover:bg-superficie hover:text-texto [&::-webkit-details-marker]:hidden">
        <ChevronRight aria-hidden className="size-4 transition-transform group-open:rotate-90" />
        Cuentas de demostración
      </summary>
      <div className="flex flex-col gap-3 border-t border-borde px-3 pt-3 pb-3">
        <p className="text-[13px] text-texto-suave">
          Datos ficticios. Código: <code className="rounded bg-realce px-1 font-mono text-texto">{OTP_DEMO}</code>
          {variante === "personal" && (
            <>
              {" "}· Contraseña: <code className="rounded bg-realce px-1 font-mono text-texto">{CLAVE_PERSONAL_DEMO}</code>
            </>
          )}
        </p>
        <ul className="flex flex-col">
          {CUENTAS[variante].map((c) => (
            <li key={c.identificador}>
              <button
                type="button"
                onClick={() => alElegir(c)}
                aria-pressed={elegida?.identificador === c.identificador}
                className="flex min-h-11 w-full flex-col items-start rounded-md px-2.5 py-1.5 text-left hover:bg-realce aria-pressed:bg-celeste-claro"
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
