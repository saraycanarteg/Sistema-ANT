import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

// Dueña: Saray. En el Bloque 1 se convierte en el inicio con aviso según el mes de la placa.
export default function Inicio() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-6 px-4 py-16">
      <h1 className="text-3xl font-semibold tracking-tight">Matrícula vehicular y turnos</h1>
      <p className="text-muted-foreground">
        Consulta lo que debes, paga en una sola orden y reserva tu turno sin intermediarios.
      </p>
      <div className="flex flex-wrap gap-3">
        <Link href="/ingresar" className={buttonVariants()}>
          Iniciar trámite
        </Link>
        <Link href="/tablero" className={buttonVariants({ variant: "outline" })}>
          Ver disponibilidad
        </Link>
      </div>
    </main>
  );
}
