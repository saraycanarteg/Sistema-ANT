FROM node:24-alpine AS base
# Versión exacta (la de packageManager) y sin scripts de instalación.
RUN npm i -g --ignore-scripts pnpm@12.26.0
WORKDIR /app

FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Sin mocks ni fecha fija por defecto; la demo pasa NEXT_PUBLIC_DEMO_FECHA como build arg.
ARG NEXT_PUBLIC_DEMO_FECHA=""
ENV NEXT_TELEMETRY_DISABLED=1 NEXT_PUBLIC_USE_MOCKS=false NEXT_PUBLIC_DEMO_FECHA=${NEXT_PUBLIC_DEMO_FECHA}
# public/ no está en el repo: se crea vacía para que el COPY de abajo no falle.
RUN mkdir -p public && pnpm build

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 NEXT_TELEMETRY_DISABLED=1
COPY --from=build --chown=node:node /app/public ./public
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
# Sin privilegios de root: la imagen de node trae el usuario "node".
USER node
EXPOSE 3000
CMD ["node", "server.js"]
