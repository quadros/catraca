#!/usr/bin/env bash
# Sobe banco + aplicação (migrações e seed rodam na subida do container). Uso: ./scripts/up.sh
set -euo pipefail
cd "$(dirname "$0")/.."
docker compose up -d --build --wait
echo
echo "Catraca no ar:"
echo "  Produto (\$WEB): http://localhost:${CATRACA_PORT:-8787}"
echo "  API de parceiros (\$API): http://localhost:${CATRACA_PORT:-8787}   (rotas em \$API/api/partner/..., cabeçalho X-Api-Key; chave no README)"
