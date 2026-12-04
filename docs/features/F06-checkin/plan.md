# F06 — Check-in · Plano

1. `src/checkin/service.js` com a regra de R10 em transação e lock no ingresso.
2. `src/web/checkin.js`: `registerSection({ id: 'checkin', order: 20, … })` + rota `POST /organizer/events/:id/checkin` com `ownedEvent`.
3. Importar em `src/app.js`.
4. `test/checkin.test.js`; `./scripts/gates.sh` verde.
5. Commits pequenos; PR `feat/F06-checkin` → main.
