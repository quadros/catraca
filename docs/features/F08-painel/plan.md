# F08 — Painel do evento · Plano

1. `src/panel/service.js` (`panelFor` com uma consulta agregada + `seatsFor`).
2. `src/web/panel.js`: `registerSection({ id: 'panel', order: 10, … })` com ids estáveis e moeda formatada.
3. Importar em `src/app.js`.
4. `test/panel.test.js`; `./scripts/gates.sh` verde.
5. Commits pequenos; PR `feat/F08-painel` → main.
