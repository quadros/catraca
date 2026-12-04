#!/usr/bin/env bash
# Fluxo do avaliador automatizado (passos 2–16 do brief) contra o produto no ar. Uso: ./scripts/flow.sh
# Variáveis opcionais: WEB, API (padrão http://localhost:${CATRACA_PORT:-8787}) e KEY (chave de parceiro).
set -euo pipefail
cd "$(dirname "$0")/.."
export WEB="${WEB:-http://localhost:${CATRACA_PORT:-8787}}"
exec node scripts/flow.mjs
