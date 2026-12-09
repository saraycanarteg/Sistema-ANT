import { urlAdmin } from "./admin";

// Primer import de sql.ts y seed.ts: lib/db lee DATABASE_URL al cargarse, así que estos
// scripts corren como dueño de las tablas mientras la app sigue con su rol mínimo.
process.env.DATABASE_URL = urlAdmin();
