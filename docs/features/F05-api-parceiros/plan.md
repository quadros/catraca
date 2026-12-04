# F05 — API de parceiros · Plano

1. `PARTNER_API_KEY` em `src/config.js` (padrão documentado) e no `docker-compose.yml`, se ainda não estiver.
2. `src/partner/api.js`: middleware de chave → `express.json` → rotas → handler de JSON malformado (422) → 404 JSON.
3. Serializadores (`startsAt` em −03:00, `checkedIn` booleano).
4. Montar em `src/app.js` em `/api/partner`.
5. `test/partner-api.test.js` (inclui rajada de 30 simultâneas em eventos novos); `./scripts/gates.sh` verde várias vezes.
6. Commits pequenos; PR `feat/F05-api-parceiros` → main.
