<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

# Proyecto: prototipo de matrícula y turnos ANT

Hackathon con entrega el martes 8 de diciembre de 2026 a las 7:00. Seis personas trabajan en
ramas separadas; **solo Saray mergea a `main`**. Plan completo: documento "Plan de trabajo v2".
Investigación, SRS y casos de abuso (MA-01…MA-09): repo `ant-sistema`.

## Reglas para personas y agentes

1. **Escribe solo en las carpetas de tu dueño** (tabla de abajo). Si necesitas algo fuera, pídeselo a su dueño.
2. **Un módulo usa a otro solo por su puerto:** `import { turnos } from "@/lib/turnos"`. Nunca importes
   archivos internos de otro módulo ni leas sus tablas.
3. **`lib/contracts/` está congelado.** Solo Saray agrega cosas; nunca se renombra ni se borra.
4. **El stub nunca desaparece:** reemplaza la implementación de `lib/<módulo>/index.ts` sin cambiar firmas.
5. **Rutas:** envuelve cada handler con `conErrores()` de `@/lib/contracts/http`, valida la entrada con
   los esquemas Zod de `@/lib/contracts` y lanza `ErrorDominio` con un código de `CODIGOS`.
6. **Todo deja rastro:** cada cambio llama a `audit.emit`, sin cédula ni placa en claro.
7. **Las páginas no importan `lib/db`:** leen datos llamando a la API (`lib/api/cliente.ts`).
8. **Fecha:** usa `hoy()` / `hoyISO()` de `@/lib/contracts`, nunca `new Date()` para lógica de negocio.
9. **Solo datos ficticios**, desde `lib/contracts/seed.ts`.
10. **Antes de un PR:** `git merge origin/main` y `pnpm check` en verde. Commits con prefijo del módulo:
    `turnos: reserva atómica de cupos`.
11. **Servicios:** el puerto de cada módulo se exporta envuelto en `conectar("<módulo>", {...})` de
    `@/lib/servicios`. Así el mismo código corre como monolito (`pnpm dev`) o con un contenedor por
    servicio (`pnpm servicios`). Nunca llames a otro módulo por HTTP a mano ni compartas estado en
    memoria entre módulos: con servicios separados viven en procesos distintos.
12. **Base de datos:** la app entra con un rol sin DDL (`ant_app`, o `svc_<servicio>` con solo sus
    esquemas). Migraciones, SQL y seed usan `DATABASE_ADMIN_URL`; nunca la uses desde la app.

## Diseño de pantallas

Limpio y usable (inspirado en Notion): predominan el **blanco** y el **celeste** de la paleta
(`#2078C2`); amarillo, rojo y café dan contraste en íconos, etiquetas y detalles (`TONO_ICONO` en
`components/app/StatCards.tsx`). Tipografía: Instrument Sans (texto), Wix Madefor Display (títulos,
`font-heading`) y Spline Sans Mono (placas, códigos, valores). Todo sale de `app/globals.css`
(`celeste`, `celeste-claro`, `celeste-oscuro`, `amarillo`, `cafe`, `rojo`, `superficie`, `realce`,
`borde`, `texto`, `texto-suave`; utilidades `panel`, `table-head`, `rotulo`, `animate-flotar`).
No inventes colores ni componentes: usa los de `components/app/`.

- **Fondos:** solo los de `components/app/Fondo.tsx` (ondas y halos muy leves, como el login de
  Control 360). Ya están en el menú lateral, el acceso y el inicio.
- **Animaciones leves:** entradas con `animate-in fade-in slide-in-from-bottom-2` (escalonadas con
  `animationDelay`), hover suave y nada que se mueva sin parar salvo los halos del fondo.
- **Prohibido:** tarjetas con un solo borde de color (arriba o a la izquierda), degradados fuertes y
  sombras pesadas. Superficies blancas con borde fino; listas y tablas con divisores.
- **Espacio horizontal:** contenido hasta `max-w-7xl`; usa dos columnas (principal + lateral de
  ~340 px) en vez de una columna angosta.
- Con sesión iniciada el menú lateral siempre está visible, también en `/tablero` y `/privacidad`.

- Página: `EncabezadoPagina` (título, migas, insignia y acción), `Tarjeta`, `Dato` (propiedad
  etiqueta/valor), `Cargando`,
  `AvisoError` (título por código de error), `Vacio`, `formatoFecha` (`components/app/Pagina.tsx`).
- `Boton` / `BotonEnlace`, `Insignia` / `EstadoInsignia`, `Aviso`, `Campo` / `Selector` / `AreaTexto` /
  `Casilla`, `Dialogo`, `StatCards`, `useNotificar()` (avisos tras cada acción).
- Datos en el cliente: `useCarga(() => api.x(), clave)` de `lib/api/useCarga.ts`; sesión con `useSesion()`.
- El estado nunca se indica solo con color (ícono o texto). Desde 360 px de ancho sin desplazamiento horizontal.
- Un panel de personal es `app/staff/<módulo>/page.tsx` con un componente `"use client"`; el menú lateral
  ya tiene su entrada (`components/app/navegacion.ts`).

## Dueños

| Persona | Carpetas y archivos |
| --- | --- |
| Saray | `app/layout.tsx`, `app/(publico)/**`, `app/(ciudadano)/**`, `app/staff/layout.tsx`, `app/staff/page.tsx`, `app/staff/ingresar/**`, `app/api/salud/**`, `components/**`, `lib/api/**`, `lib/mocks/**`, `lib/contracts/**`, `lib/db/**`, `lib/utils.ts`, `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`, `docker-compose.yml`, `Dockerfile`, `drizzle.config.ts`, `next.config.ts`, `scripts/db/**`, `.github/**`, `README.md`, `AGENTS.md`, `lib/servicios/**`, `app/interno/**`, `infra/**`, `scripts/servicios/**` |
| Carlos | `proxy.ts`, `app/api/auth/**`, `app/api/excepciones/**`, `app/api/rtv/**`, `lib/identity/**`, `lib/excepciones/**`, `lib/rtv/**`, `app/staff/rtv/**`, `app/staff/excepciones/**` |
| Alexander | `app/api/turnos/**`, `lib/turnos/**`, `app/staff/turnos/**`, `scripts/concurrencia.ts` |
| Alexander T. | `app/api/pagos/**`, `lib/pagos/**`, `lib/externos/**`, `app/staff/pagos/**` |
| Pablo | `app/api/tramites/**`, `app/api/registro/**`, `app/api/integracion/**`, `lib/tramites/**`, `lib/registro/**`, `lib/integracion/**`, `app/staff/ventanilla/**`, `app/staff/historico/**`, `app/staff/integracion/**`, `app/documentos/**` |
| Kenned | `app/api/auditoria/**`, `app/api/privacidad/**`, `lib/audit/**`, `lib/antifraude/**`, `lib/conciliacion/**`, `lib/privacidad/**`, `app/staff/auditoria/**`, `app/staff/privacidad/**` |

Cada módulo con base tiene `schema.ts` (su `pgSchema`), `seed.ts` (sus datos) y, si necesita triggers,
`sql/*.sql`. Esquemas: `identidad` (Carlos, incluye excepciones), `rtv` (Carlos), `turnos` (Alexander),
`pagos` (Alexander T., incluye simuladores), `tramites`, `registro`, `integracion` (Pablo) y
`auditoria` (Kenned, incluye antifraude y LOPDP).

## Servicios

Con `pnpm servicios` cada dueño corre en su contenedor, con la misma imagen y `SERVICIO=<nombre>`
(`lib/servicios/mapa.ts`). El gateway (`infra/gateway/nginx.conf`) reparte `/api/<módulo>/*`, y
`web` sirve las páginas, `/api/salud` y `/api/auth/me`.

| Servicio | Módulos | Si se cae |
| --- | --- | --- |
| `identidad` | identity, excepciones | No se puede ingresar. Quien ya tiene sesión sigue con el JWT (`sesion.degradada`). |
| `rtv` | rtv | 503 en `/api/rtv/*` |
| `turnos` | turnos | 503 en `/api/turnos/*` y en el check-in de RTV |
| `pagos` | pagos, externos | 503 en `/api/pagos/*` y en lo que lo consulta (reserva, conciliación) |
| `tramites` | tramites, registro, integracion | 503 en sus rutas y en lo que los consulta |
| `auditoria` | audit, antifraude, conciliacion, privacidad | `audit.emit` encola y reintenta, y `antifraude.evaluar` deja pasar |

Las llamadas entre servicios van a `/interno/<módulo>/<método>` con `SERVICIO_TOKEN`, un tiempo
máximo y un cortacircuitos. Los errores de dominio llegan tal cual; si el dueño no responde, se
devuelve `SERVICIO_NO_DISPONIBLE` (503) o el respaldo que declare su `conectar()`.
Postgres sigue siendo compartido: si cae la base, cae todo.
