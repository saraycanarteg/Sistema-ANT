import type { Metadata } from "next";
import { PaginaPublica } from "@/components/app/publico/PaginaPublica";
import { Privacidad } from "@/components/app/publico/Privacidad";

export const metadata: Metadata = { title: "Privacidad" };

export default function PaginaPrivacidad() {
  return (
    <PaginaPublica>
      <Privacidad />
    </PaginaPublica>
  );
}
