import "./como-admin";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { sql } from "../../lib/db";

// Ejecuta lib/<módulo>/sql/*.sql en orden alfabético: triggers y funciones que Drizzle no crea.
async function main() {
  for (const modulo of readdirSync("lib").sort()) {
    const dir = join("lib", modulo, "sql");
    if (!existsSync(dir)) continue;
    for (const archivo of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
      await sql.unsafe(readFileSync(join(dir, archivo), "utf8"));
      console.log(`sql ${modulo}/${archivo} ok`);
    }
  }
  await sql.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
