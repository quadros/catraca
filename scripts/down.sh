#!/usr/bin/env bash
# Derruba tudo o que a subida iniciou. Uso: ./scripts/down.sh [--volumes]  (--volumes apaga também o banco)
set -euo pipefail
cd "$(dirname "$0")/.."
docker compose down --remove-orphans "$@"
