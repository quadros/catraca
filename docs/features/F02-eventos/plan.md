# F02 — Eventos do organizador · Plano

1. Migração `002_events.sql`.
2. `src/events/money.js`/helpers de parse (preço em reais → centavos; `datetime-local` −03:00 → `Date`) com testes unitários.
3. `src/events/hooks.js` e `src/web/manage-sections.js` (registros vazios).
4. `src/events/repo.js` (validação, CRUD, publicação, consultas por dono e à venda, `lockEvent`).
5. `src/web/organizer.js` (rotas, middleware `ownedEvent`, `renderManagePage`); trocar o `/organizer` provisório da F01.
6. Montar o router em `src/app.js`.
7. `test/events.test.js`; `./scripts/gates.sh` verde.
8. Verificação manual com `up.sh`: criar/publicar como A, isolamento com B.
