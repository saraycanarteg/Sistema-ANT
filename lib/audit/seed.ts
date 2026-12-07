import { emitFallidos } from "./bitacora";
import { audit } from "./index";

// Dueño: Kenned. Lo ejecuta scripts/db/seed.ts dentro de pnpm db:seed.
// Abre la cadena con un evento de sistema: el seq 1 apunta al génesis (64 ceros).
export async function seed(): Promise<void> {
  const antes = emitFallidos();
  await audit.emit({
    tipo: "sistema.bitacora_iniciada",
    actor: "sistema",
    datos: { version: "ant-bitacora/v1", origen: "pnpm db:seed" },
  });
  // emit nunca lanza (no debe romper a otros módulos), pero el seed sí debe fallar.
  if (emitFallidos() > antes) throw new Error("audit.emit falló durante el seed");
}
