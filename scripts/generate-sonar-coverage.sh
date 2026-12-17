#!/usr/bin/env bash
set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$root"

mkdir -p coverage

{
  sed 's|^SF:|SF:apps/api/|' apps/api/coverage/lcov.info
  sed 's|^SF:|SF:apps/web/|' apps/web/coverage/lcov.info
} > coverage/sonar-lcov.info

echo "Informe combinado:"
grep '^SF:' coverage/sonar-lcov.info
