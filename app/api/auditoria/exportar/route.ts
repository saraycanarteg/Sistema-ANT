import { conErrores } from "@/lib/contracts/http";
import { hoyISO } from "@/lib/contracts";
import { audit } from "@/lib/audit";
import { exportarBitacora } from "@/lib/audit/bitacora";
import { identity } from "@/lib/identity";

// Cadena completa en JSON abierto para un verificador externo
// (node lib/audit/verificador-externo.mjs bitacora.json). No lleva datos personales.
export const GET = conErrores(async (req) => {
  const sesion = await identity.requireSession(req, ["auditor", "supervisor"]);
  const exportacion = await exportarBitacora();
  // Exportar la bitácora también deja rastro (después de leerla, para no moverla).
  await audit.emit({
    tipo: "auditoria.exportada",
    actor: sesion.usuarioId,
    datos: { total: exportacion.total, cabezaSeq: exportacion.cabeza?.seq ?? null },
  });
  return new Response(JSON.stringify(exportacion, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="bitacora-${hoyISO()}.json"`,
    },
  });
});
