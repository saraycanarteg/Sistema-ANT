import "./como-admin";
import { sql } from "../../lib/db";
import { seed as audit } from "../../lib/audit/seed";
import { seed as identity } from "../../lib/identity/seed";
import { seed as integracion } from "../../lib/integracion/seed";
import { seed as pagos } from "../../lib/pagos/seed";
import { seed as registro } from "../../lib/registro/seed";
import { seed as rtv } from "../../lib/rtv/seed";
import { seed as tramites } from "../../lib/tramites/seed";
import { seed as turnos } from "../../lib/turnos/seed";

// Orden fijo: cada módulo solo escribe en su esquema, a partir de lib/contracts/seed.ts.
const modulos = { identity, registro, tramites, pagos, turnos, rtv, integracion, audit };

async function main() {
  for (const [nombre, seed] of Object.entries(modulos)) {
    await seed();
    console.log(`seed ${nombre} ok`);
  }
  await sql.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
