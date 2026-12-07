import Link from "next/link";

// Dueña: Saray. Cada dueño monta su panel en app/staff/<módulo>/ dentro de este layout.
const secciones = [
  { href: "/staff/rtv", nombre: "RTV" },
  { href: "/staff/ventanilla", nombre: "Ventanilla" },
  { href: "/staff/turnos", nombre: "Turnos" },
  { href: "/staff/pagos", nombre: "Pagos" },
  { href: "/staff/integracion", nombre: "Integración" },
  { href: "/staff/historico", nombre: "Histórico" },
  { href: "/staff/excepciones", nombre: "Excepciones" },
  { href: "/staff/auditoria", nombre: "Auditoría" },
  { href: "/staff/privacidad", nombre: "Privacidad" },
];

export default function StaffLayout({ children }: LayoutProps<"/staff">) {
  return (
    <div className="flex min-h-full flex-1 flex-col md:flex-row">
      <nav className="flex gap-1 overflow-x-auto border-b p-3 md:w-56 md:flex-col md:border-b-0 md:border-r">
        <Link href="/staff" className="px-2 py-1 text-sm font-semibold">
          Personal ANT
        </Link>
        {secciones.map((s) => (
          <Link key={s.href} href={s.href} className="rounded px-2 py-1 text-sm hover:bg-muted">
            {s.nombre}
          </Link>
        ))}
      </nav>
      <main className="flex-1 p-4 md:p-6">{children}</main>
    </div>
  );
}
