#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# Crea .env a partir de .env.example y genera secretos aleatorios.
# Uso: bash scripts/init-env.sh [--force]
# ---------------------------------------------------------------------------
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$root"

force=false
if [[ "${1:-}" == "--force" ]]; then
  force=true
fi

if [[ -f .env && "$force" != true ]]; then
  echo ".env ya existe; no se modifica. Usa --force para regenerarlo."
  exit 0
fi

if [[ ! -f .env.example ]]; then
  echo "ERROR: no existe .env.example." >&2
  exit 1
fi

generate_secret() {
  if command -v openssl >/dev/null 2>&1; then
    openssl rand -hex 32
  else
    head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n'
  fi
}

db_password="$(generate_secret)"

sed \
  -e "s|cambia_esto_por_un_secreto_fuerte|${db_password}|g" \
  .env.example > .env

chmod 600 .env
echo "Creado .env con secretos aleatorios."
