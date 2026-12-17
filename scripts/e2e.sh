#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# Pruebas E2E con Playwright contra un stack Docker Compose aislado.
#
# - Usa un proyecto Compose propio (<slug>-e2e), así que no toca los
#   contenedores ni volúmenes de tu entorno de desarrollo.
# - Puertos dedicados para poder convivir con `docker compose up`.
# - El navegador (Chromium) corre en el host y entra por WEB_PORT.
#
# Uso:
#   pnpm e2e                # levanta el stack, ejecuta los tests y lo destruye
#   E2E_KEEP=1 pnpm e2e     # deja el stack vivo para depurar
#   pnpm e2e:down           # limpia un stack E2E que quedó activo
#
# Overrides opcionales de puertos:
#   E2E_WEB_PORT=8180 E2E_API_PORT=3100 E2E_DB_PORT=5532 pnpm e2e
# ---------------------------------------------------------------------------
set -euo pipefail

if ! command -v docker >/dev/null 2>&1; then
  echo "error: docker no está instalado o no está en PATH" >&2
  exit 1
fi

if ! docker compose version >/dev/null 2>&1; then
  echo "error: se requiere Docker Compose v2 (docker compose)" >&2
  exit 1
fi

if [ ! -f .env ]; then
  echo "error: falta .env. Ejecuta scripts/init-env.sh o copia .env.example a .env" >&2
  exit 1
fi

export COMPOSE_PROJECT_NAME="$(basename "$PWD")-e2e"
export WEB_PORT="${E2E_WEB_PORT:-8180}"
export API_PORT="${E2E_API_PORT:-3100}"
export POSTGRES_IP="db"
export POSTGRES_PORT="5432"
export POSTGRES_HOST_PORT="${E2E_DB_PORT:-5532}"

# VITE_API_URL se hornea en build: el navegador del host llama al API por su
# puerto publicado, no por el nombre de servicio interno.
export VITE_API_URL="http://localhost:${API_PORT}/api/v1"
export CORS_ORIGIN="http://localhost:${WEB_PORT}"
export E2E_BASE_URL="http://localhost:${WEB_PORT}"
# La web y la API están en orígenes distintos: la CSP de la web debe
# permitir el origen de la API en connect-src.
export CSP_CONNECT_SRC="'self' https://www.google.com http://localhost:${API_PORT}"

port_in_use() {
  local port="$1"
  node -e '
    const net = require("net");
    const server = net.createServer();
    server.once("error", (error) => {
      process.exit(error.code === "EADDRINUSE" ? 0 : 1);
    });
    server.once("listening", () => server.close(() => process.exit(1)));
    server.listen(Number(process.argv[1]), "127.0.0.1");
  ' "$port"
}

if [ -n "$(docker compose -p "$COMPOSE_PROJECT_NAME" ps -q 2>/dev/null)" ]; then
  echo "error: hay un stack E2E activo ($COMPOSE_PROJECT_NAME)." >&2
  echo "       Ejecuta 'pnpm e2e:down' antes de repetir." >&2
  exit 1
fi

for port in "$WEB_PORT" "$API_PORT" "$POSTGRES_HOST_PORT"; do
  if port_in_use "$port"; then
    echo "error: el puerto $port ya está en uso." >&2
    echo "       Libera el puerto o define E2E_WEB_PORT/E2E_API_PORT/E2E_DB_PORT." >&2
    exit 1
  fi
done

cleanup() {
  if [ "${E2E_KEEP:-0}" = "1" ]; then
    echo "E2E_KEEP=1: se conserva el stack ($COMPOSE_PROJECT_NAME)."
    echo "  Web: http://localhost:${WEB_PORT}"
    echo "  API: http://localhost:${API_PORT}/api/v1"
    return
  fi
  docker compose -p "$COMPOSE_PROJECT_NAME" down -v --remove-orphans >/dev/null 2>&1 || true
}
trap cleanup EXIT

echo "Levantando stack E2E (${COMPOSE_PROJECT_NAME})..."
echo "  Web: http://localhost:${WEB_PORT}"
echo "  API: http://localhost:${API_PORT}/api/v1"

docker compose -p "$COMPOSE_PROJECT_NAME" up -d --build

wait_for_url() {
  local url="$1"
  local name="$2"
  local attempts=120
  local i=0

  until node -e '
    fetch(process.argv[1])
      .then((response) => process.exit(response.ok ? 0 : 1))
      .catch(() => process.exit(1));
  ' "$url" >/dev/null 2>&1; do
    i=$((i + 1))
    if [ "$i" -ge "$attempts" ]; then
      echo "error: $name no respondió en $url tras $attempts intentos" >&2
      docker compose -p "$COMPOSE_PROJECT_NAME" logs --tail=80 >&2 || true
      exit 1
    fi
    sleep 2
  done
}

echo "Esperando a que la API y la web estén listas..."
wait_for_url "http://localhost:${API_PORT}/api/v1/health" "la API"
wait_for_url "http://localhost:${WEB_PORT}/healthz" "la web"

echo "Ejecutando Playwright..."
pnpm --filter ./apps/e2e run e2e
