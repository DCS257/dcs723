# syntax=docker/dockerfile:1

# ---------------------------------------------------------------------------
# packages/database — Runner de migraciones (node-pg-migrate)
# Contexto de build: la RAÍZ del monorepo (ver docker-compose.yml).
# Se ejecuta como job de un solo uso antes de arrancar la API.
# ---------------------------------------------------------------------------

FROM node:24.22.2-alpine AS base
ENV PNPM_HOME="/pnpm" \
    PATH="/pnpm:$PATH" \
    HUSKY=0
RUN corepack enable
WORKDIR /app

# Instala las dependencias del paquete de base de datos.
COPY pnpm-workspace.yaml pnpm-lock.yaml package.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY apps/e2e/package.json apps/e2e/
COPY packages/database/package.json packages/database/
COPY packages/contracts/package.json packages/contracts/
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
    pnpm install --frozen-lockfile --filter @dcs723/database...

# Copia el código/migraciones del paquete.
COPY packages/database packages/database

WORKDIR /app/packages/database

# Por defecto aplica todas las migraciones pendientes.
# DATABASE_URL se inyecta por variable de entorno en tiempo de ejecución.
CMD ["pnpm", "migrate:up"]
