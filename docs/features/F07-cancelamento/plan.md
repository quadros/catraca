# F07 — Cancelamento de evento · Plano

1. `src/cancel/service.js` (transação com lock do evento, transições de ingressos).
2. `src/web/cancel.js`: seção `cancel` (ordem 90) + `POST /organizer/events/:id/cancel`.
3. Importar em `src/app.js`.
4. Conferir que a gestão (F02) esconde edição/publicação de cancelado; ajustar só se faltar.
5. `test/cancel.test.js` (inclui resposta tardia); `./scripts/gates.sh` verde.
6. Commits pequenos; PR `feat/F07-cancelamento` → main.
