import type { Metadata } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans } from "next/font/google";
import { NotificacionesProvider } from "@/components/app/Notificaciones";
import { SesionProvider } from "@/components/app/SesionProvider";
import { cn } from "@/lib/utils";
import "./globals.css";

const plexSans = IBM_Plex_Sans({
  variable: "--font-plex-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const plexMono = IBM_Plex_Mono({
  variable: "--font-plex-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
});

export const metadata: Metadata = {
  title: {
    default: "Matrícula y turnos",
    template: "%s · Matrícula y turnos",
  },
  description: "Prototipo de matriculación vehicular: una sola puerta, pago antes del turno y trazabilidad.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={cn("h-full antialiased font-sans", plexSans.variable, plexMono.variable)}>
      <body className="min-h-full flex flex-col">
        <SesionProvider>
          <NotificacionesProvider>{children}</NotificacionesProvider>
        </SesionProvider>
      </body>
    </html>
  );
}
