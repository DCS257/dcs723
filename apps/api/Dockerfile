# syntax=docker/dockerfile:1

# ---------------------------------------------------------------------------
# apps/api — Backend Node.js + Express + TypeScript (build multietapa)
# Contexto de build: la RAÍZ del monorepo (ver docker-compose.yml).
# Requiere: pnpm-workspace.yaml y pnpm-lock.yaml en la raíz.
# ---------------------------------------------------------------------------

# ---------- Etapa base: Node LTS + pnpm vía corepack ----------
FROM node:24.22.2-alpine AS base
ENV PNPM_HOME="/pnpm" \
    PATH="/pnpm:$PATH" \
    HUSKY=0
RUN corepack enable
WORKDIR /app

# ---------- Etapa de dependencias: instala todo el workspace ----------
FROM base AS deps
# Solo los manifiestos, para aprovechar la caché de capas de Docker.
COPY pnpm-workspace.yaml pnpm-lock.yaml package.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY apps/e2e/package.json apps/e2e/
COPY packages/database/package.json packages/database/
COPY packages/contracts/package.json packages/contracts/
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
    pnpm install --frozen-lockfile

# ---------- Etapa de build: compila TypeScript ----------
FROM deps AS build
COPY . .
RUN pnpm --filter @dcs723/contracts build
RUN pnpm --filter @dcs723/api build

# pnpm deploy aísla la app con SOLO sus dependencias de producción.
RUN pnpm --filter @dcs723/api deploy --prod /prod/api

# ---------- Etapa de runtime: imagen mínima y sin root ----------
FROM base AS runtime
ENV NODE_ENV=production
WORKDIR /app
# Solo lo necesario en runtime: dependencias de producción, build y manifiesto.
COPY --from=build /prod/api/node_modules ./node_modules
COPY --from=build /prod/api/dist ./dist
COPY --from=build /prod/api/package.json ./package.json
# El logger escribe aquí; el usuario no root necesita permisos de escritura.
RUN mkdir -p /app/logs && chown node:node /app/logs
USER node
EXPOSE 3000
CMD ["node", "dist/index.js"]
