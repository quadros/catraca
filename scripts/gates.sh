#!/usr/bin/env bash
# Gates do projeto: checagem de sintaxe + testes automatizados, em containers isolados (sem portas no host).
# Cada execução usa um projeto Compose próprio, então vários worktrees podem rodar gates ao mesmo tempo.
set -euo pipefail
cd "$(dirname "$0")/.."
PROJECT="catraca-gates-$$-$RANDOM"
DC=(docker compose -p "$PROJECT" -f docker-compose.test.yml)
cleanup() { "${DC[@]}" down -v --remove-orphans >/dev/null 2>&1 || true; }
trap cleanup EXIT
"${DC[@]}" build --quiet tests
set +e
"${DC[@]}" run --rm tests
STATUS=$?
set -e
if [ "$STATUS" -eq 0 ]; then echo "GATES: OK"; else echo "GATES: FALHOU ($STATUS)"; fi
exit "$STATUS"
