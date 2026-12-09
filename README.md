# Sistema ANT · matrícula y turnos

Prototipo de hackathon: una sola puerta para matricular un vehículo. Prevalidación unificada,
pago antes del turno, cupos exactos con QR de un solo uso, RTV, cierre con el registro nacional
(puerto intercambiable con el legado SUIT y cola de contingencia), bitácora encadenada y
conciliación diaria. Investigación y SRS: repo `ant-sistema`.

Stack: Next.js 16 (App Router) · shadcn/ui · Drizzle ORM · PostgreSQL 17 en Docker.

## Arranque

Requisitos: Docker Desktop, Node 22.13 o superior (recomendado 24) y pnpm
(`npm i -g pnpm`; en Windows `corepack enable` suele fallar por permisos).

```bash
pnpm install
cp .env.example .env
pnpm db:reset   # borra y levanta PostgreSQL, aplica esquemas y carga datos
pnpm dev        # http://localhost:3000  ·  prueba: http://localhost:3000/api/salud
```

`DATABASE_URL` es el rol de ejecución sin DDL; `DATABASE_MIGRATION_URL` es el dueño de la
base usado por `db:push` y las pruebas de integración de la bitácora, nunca por la app.
`POSTGRES_PASSWORD` y `DB_PASSWORD_APP` son valores locales
de demostración en `.env.example`; usa secretos fuera de Git en cualquier despliegue.
`TRUSTED_PROXY=1` solo debe usarse cuando el proxy sobrescribe `X-Forwarded-For` y la app no
es accesible directamente desde Internet.

## Comandos

| Comando | Qué hace |
| --- | --- |
| `pnpm db:up` | Levanta solo PostgreSQL (puerto 5434) |
| `pnpm db:push` | Aplica los `lib/*/schema.ts`, los `lib/*/sql/*.sql` y los roles de base (`db:roles`) |
| `pnpm db:roles:verificar` | Prueba que ningún rol de la app pueda hacer DDL, apagar triggers ni leer esquemas ajenos |
| `pnpm db:alterar-bitacora` | Demo E9: altera un evento como DBA (rol dueño) para que la verificación lo detecte |
| `pnpm db:seed` | Ejecuta el `seed.ts` de cada módulo |
| `pnpm db:reset` | Borra el volumen y hace up, push y seed |
| `pnpm check` | Lint, tipos y build. Obligatorio antes de cada PR |
| `pnpm demo` | `db:reset` y luego base y app en contenedores (`docker compose --profile app up --build`) |
| `pnpm servicios` | `db:reset` y luego un contenedor por módulo detrás del gateway, en http://localhost:3000 |
| `pnpm servicios:caida` | Apaga pagos, identidad y auditoría de a uno y comprueba que el resto sigue atendiendo |
| `pnpm servicios:bajar` | Detiene los contenedores de `pnpm servicios` |

## Servicios separados

`pnpm dev` corre todo en un proceso. `pnpm servicios` levanta la misma imagen seis veces, una por
dueño (`identidad`, `rtv`, `turnos`, `pagos`, `tramites`, `auditoria`), más `web` (páginas) y un
gateway nginx. Si un servicio se cae, solo sus rutas responden `503 SERVICIO_NO_DISPONIBLE`. Si su
proceso termina por un error, docker lo reinicia. `GET /api/salud` dice cuáles responden. Detalle y
reglas: `AGENTS.md`.

```bash
docker compose --profile servicios stop pagos    # simula la caída
curl localhost:3000/api/salud                    # "pagos": "caido", el resto "arriba"
docker compose --profile servicios start pagos
```

Para usar otros puertos: `PUERTO_WEB=3300 PUERTO_DB=5436 pnpm servicios`.

## Backend simulado

`NEXT_PUBLIC_USE_MOCKS` dice qué módulos responde `lib/mocks/` (en el navegador, sin base) con las
mismas formas de `lib/contracts/api.ts`:

- `true`: todo simulado, sin base ni backend.
- `false`: todo contra la API real.
- Una lista, como `tramites,pagos,turnos,integracion,privacidad`: solo esos módulos se simulan; el
  resto (por ejemplo el ingreso con OTP) usa la API real. Es el valor actual: cuando la API de un
  módulo llega a `main`, se quita de la lista en `.env.example` y en el `Dockerfile`.

Tras cambiarlo, reinicia `pnpm dev`. Para empezar la demo de cero: borra `ant-mocks-v1` del
localStorage del navegador.

## Datos de demo

- OTP de ciudadanos: `123456`. Personal: contraseña `demo1234` más OTP.
- Ciudadana principal: Ana Demo, cédula `1700000019`.
- Placas y caso de cada una: `lib/contracts/seed.ts`. `DEMO_FECHA=2026-06-15`.

Reglas de trabajo y dueños de carpetas: [`AGENTS.md`](AGENTS.md).
