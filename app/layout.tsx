import type { Metadata } from "next";
import { Instrument_Sans, Spline_Sans_Mono, Wix_Madefor_Display } from "next/font/google";
import { NotificacionesProvider } from "@/components/app/Notificaciones";
import { SesionProvider } from "@/components/app/SesionProvider";
import { cn } from "@/lib/utils";
import "./globals.css";

// Tipografía de la referencia de diseño: Instrument Sans (texto), Wix Madefor Display (titulares)
// y Spline Sans Mono (placas, códigos, cifras).
const instrument = Instrument_Sans({ variable: "--font-instrument", subsets: ["latin"], weight: ["400", "500", "600", "700"] });
const wixDisplay = Wix_Madefor_Display({ variable: "--font-wix-display", subsets: ["latin"], weight: ["600", "700"] });
const splineMono = Spline_Sans_Mono({ variable: "--font-spline-mono", subsets: ["latin"], weight: ["400", "500", "600"] });

export const metadata: Metadata = {
  title: {
    default: "Matrícula y turnos",
    template: "%s · Matrícula y turnos",
  },
  description: "Prototipo de matriculación vehicular: una sola puerta, pago antes del turno y trazabilidad.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={cn("h-full antialiased font-sans", instrument.variable, wixDisplay.variable, splineMono.variable)}>
      <body className="min-h-full flex flex-col">
        <SesionProvider>
          <NotificacionesProvider>{children}</NotificacionesProvider>
        </SesionProvider>
      </body>
    </html>
  );
}
