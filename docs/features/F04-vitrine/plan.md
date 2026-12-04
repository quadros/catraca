# F04 — Vitrine e Meus ingressos · Plano

1. `src/web/storefront.js`: vitrine `/` (usa `listOnSale` + `seatsForMany`).
2. Página do evento `/events/:id` com a área de compra condicionada a vagas e papel.
3. `POST /events/:id/purchase` mapeando os erros do motor para 409/422/404.
4. `/my/tickets` com rótulos de status.
5. Montar o router em `src/app.js`; link "Meus ingressos" no layout para participante.
6. `test/storefront.test.js`; `./scripts/gates.sh` verde.
7. Commits pequenos; PR `feat/F04-vitrine` → main.
