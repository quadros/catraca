# F03 — Motor de vendas · Plano

1. Migração `003_sales.sql`.
2. `src/sales/status.js`, `src/sales/codes.js` (gerador de código).
3. `src/sales/gateway.js` (perfis, `submitCharge`, `deliverDue`) + `test/gateway.test.js`.
4. `src/sales/engine.js` (`purchase` com lock do evento, `seatsFor`, `seatsForMany`, consultas, `applyGatewayResult`).
5. `src/sales/worker.js` e start em `src/server.js` / `test/helpers.js`.
6. `src/sales/index.js` registrando o validador de lotação (R03) no gancho da F02; importado por `src/app.js`.
7. `src/tools/sales.js` (CLI de inspeção).
8. `test/sales.test.js`, `test/sales-concurrency.test.js`; rodar gates várias vezes.
9. Verificação manual com `up.sh`: compra via CLI com 0001 confirma em ≤ 5 s.
