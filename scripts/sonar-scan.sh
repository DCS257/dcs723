#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# Ejecuta el scanner de SonarQube en Docker usando variables de entorno.
# Requiere: SONAR_HOST_URL y SONAR_TOKEN.
# Opcional: SONAR_SCANNER_IMAGE (por defecto local/sonar-scanner-node20:4.4)
# ---------------------------------------------------------------------------
set -euo pipefail

: "${SONAR_HOST_URL:?define SONAR_HOST_URL}"
: "${SONAR_TOKEN:?define SONAR_TOKEN}"

image="${SONAR_SCANNER_IMAGE:-local/sonar-scanner-node20:4.4}"

docker run --rm \
  -e SONAR_HOST_URL \
  -e SONAR_TOKEN \
  -e SONAR_SCANNER_OPTS="--add-opens=java.base/java.lang=ALL-UNNAMED" \
  -v "$(pwd):/usr/src" \
  -w /usr/src \
  --entrypoint sonar-scanner \
  "$image" \
  -Dsonar.host.url="$SONAR_HOST_URL" \
  -Dsonar.scm.disabled=true
