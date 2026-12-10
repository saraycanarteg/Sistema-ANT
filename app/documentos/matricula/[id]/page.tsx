import type { Metadata } from "next";
import { Suspense } from "react";
import { Cargando } from "@/components/app/Pagina";
import { DocumentoMatricula } from "./DocumentoMatricula";

export const metadata: Metadata = { title: "Documento de matrícula" };

export default function PaginaDocumentoMatricula() {
  return (
    <Suspense fallback={<Cargando texto="Cargando documento de matrícula…" />}>
      <DocumentoMatricula />
    </Suspense>
  );
}
