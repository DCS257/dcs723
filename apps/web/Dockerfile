# syntax=docker/dockerfile:1

# ---------------------------------------------------------------------------
# apps/web — Frontend React + Vite + TypeScript servido por Nginx
# Contexto de build: la RAÍZ del monorepo (ver docker-compose.yml).
# ---------------------------------------------------------------------------

# ---------- Etapa de build: compila los estáticos con Vite ----------
FROM node:24.22.2-alpine AS build
ENV PNPM_HOME="/pnpm" \
    PATH="/pnpm:$PATH" \
    HUSKY=0
RUN corepack enable
WORKDIR /app

COPY pnpm-workspace.yaml pnpm-lock.yaml package.json ./
COPY apps/web/package.json apps/web/
COPY apps/e2e/package.json apps/e2e/
COPY apps/api/package.json apps/api/
COPY packages/database/package.json packages/database/
COPY packages/contracts/package.json packages/contracts/
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
    pnpm install --frozen-lockfile

COPY . .
RUN pnpm --filter @dcs723/contracts build
# Las variables VITE_* se hornean en el bundle en tiempo de build.
ARG VITE_API_URL
ARG VITE_RECAPTCHA_SITE_KEY
ENV VITE_API_URL=${VITE_API_URL} \
    VITE_RECAPTCHA_SITE_KEY=${VITE_RECAPTCHA_SITE_KEY}
RUN pnpm --filter @dcs723/web build

# ---------- Etapa de runtime: Nginx sirviendo los estáticos ----------
FROM nginx:1.27-alpine AS runtime
# Orígenes permitidos en connect-src de la CSP. El entrypoint oficial de
# nginx sustituye ${CSP_CONNECT_SRC} en la plantilla con envsubst; el valor
# por defecto no incluye hosts de localhost y cada entorno añade el origen
# de su API cuando no comparte origen con la web.
ENV CSP_CONNECT_SRC="'self' https://www.google.com"
COPY apps/web/nginx.conf /etc/nginx/templates/default.conf.template
COPY --from=build /app/apps/web/dist /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
