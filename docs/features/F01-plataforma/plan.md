# F01 — Plataforma e acesso · Plano

1. `package.json` (ESM, scripts `start`, `migrate`, `seed`, `check`, `test`), dependências `express` e `pg`, `package-lock.json`.
2. `Dockerfile` (node:20-alpine, `npm ci --omit=dev`), `.dockerignore`.
3. `docker-compose.yml` (db + app com healthchecks) e `docker-compose.test.yml` (db efêmero + tests).
4. `src/config.js`, `src/db.js`, `src/ids.js`, `src/migrate.js`, `src/migrations/001_platform.sql`.
5. `src/web/layout.js` (`html`, `raw`, `page`, formatação de moeda e data −03:00).
6. `src/web/auth.js`: hash de senha, sessão, guardas, rotas de cadastro/login/logout.
7. `src/app.js`, `src/server.js`, `/health`, 404/500.
8. `src/seed.js` idempotente.
9. `scripts/up.sh`, `scripts/down.sh`, `scripts/gates.sh` (executáveis, `set -euo pipefail`).
10. Testes `test/helpers.js` e `test/platform.test.js`; rodar `./scripts/gates.sh`.
11. Verificação manual: up → login com as 3 contas → down → `docker ps` vazio → up de novo.
12. `README.md` inicial (como rodar, endereços, credenciais) e `docs/state.json` atualizado.
