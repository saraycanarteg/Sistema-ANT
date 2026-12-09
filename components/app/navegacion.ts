import {
  CalendarClock,
  FilePlus2,
  FileText,
  History,
  LayoutGrid,
  Lock,
  Network,
  ScrollText,
  ShieldAlert,
  ShieldCheck,
  Stamp,
  UserCog,
  Wallet,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import type { Rol } from "@/lib/contracts";

export type Area = "ciudadano" | "personal";

export interface ItemNav {
  href: string;
  etiqueta: string;
  icono: LucideIcon;
  /** Roles que ven la entrada en el menú (el permiso real lo valida cada ruta de la API). */
  roles: Rol[];
  /** Marca activo también en subrutas. */
  prefijos?: string[];
  /** Subrutas que no caben en un prefijo. */
  patron?: RegExp;
}

/** Menú por área. Cada dueño monta su panel en la ruta de su entrada (AGENTS.md). */
export const NAVEGACION: Record<Area, ItemNav[]> = {
  ciudadano: [
    { href: "/tramites", etiqueta: "Mis trámites", icono: FileText, roles: ["ciudadano"], patron: /^\/(tramite\/(?!nuevo)|turno\/)/ },
    { href: "/tramite/nuevo", etiqueta: "Nuevo trámite", icono: FilePlus2, roles: ["ciudadano"] },
    { href: "/tablero", etiqueta: "Disponibilidad", icono: CalendarClock, roles: ["ciudadano"] },
    { href: "/privacidad", etiqueta: "Mis datos", icono: ShieldCheck, roles: ["ciudadano"] },
  ],
  personal: [
    { href: "/staff", etiqueta: "Resumen", icono: LayoutGrid, roles: ["supervisor"] },
    { href: "/staff/rtv", etiqueta: "Revisión técnica", icono: Wrench, roles: ["rtv"], prefijos: ["/staff/rtv/"] },
    { href: "/staff/ventanilla", etiqueta: "Ventanilla", icono: Stamp, roles: ["ventanilla"], prefijos: ["/staff/ventanilla/"] },
    { href: "/staff/turnos", etiqueta: "Turnos y sedes", icono: CalendarClock, roles: ["supervisor"], prefijos: ["/staff/turnos/"] },
    { href: "/staff/pagos", etiqueta: "Pagos y fuentes", icono: Wallet, roles: ["supervisor"], prefijos: ["/staff/pagos/"] },
    { href: "/staff/integracion", etiqueta: "Integración", icono: Network, roles: ["supervisor"] },
    { href: "/staff/historico", etiqueta: "Consulta histórica", icono: History, roles: ["ventanilla", "supervisor", "auditor"] },
    { href: "/staff/excepciones", etiqueta: "Excepciones", icono: ShieldAlert, roles: ["ventanilla", "supervisor", "auditor"], prefijos: ["/staff/excepciones/"] },
    { href: "/staff/cuentas", etiqueta: "Cuentas", icono: UserCog, roles: ["supervisor"] },
    { href: "/staff/auditoria", etiqueta: "Auditoría", icono: ScrollText, roles: ["auditor", "supervisor"], prefijos: ["/staff/auditoria/"] },
    { href: "/staff/privacidad", etiqueta: "Privacidad", icono: Lock, roles: ["auditor"] },
  ],
};
