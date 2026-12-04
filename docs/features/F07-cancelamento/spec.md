# F07 — Cancelamento de evento · Spec

Wave W5 (paralela com F06 e F08). Consome F02 (`lockEvent`, página de gestão, `ownedEvent`, `renderManagePage`,
`registerSection`, bloqueio de edição/publicação de cancelado), F03 (`applyGatewayResult` só muda `pending`, `seatsFor`
zera em cancelado, `purchase` recusa não-publicado), F04 (vitrine usa `listOnSale`/`getOnSale`), F05 (API usa os mesmos).
Critérios: F07-AC01…AC03, X-F02-F07-01, X-F03-F07-01, X-F04-F07-01, X-F05-F07-01.

## Arquivos
- `src/cancel/service.js` — `cancelEvent(organizerId, eventId)` → `{ ok, error?, refunded, cancelled }`.
- `src/web/cancel.js` — seção e rota; importado por `src/app.js`.
- `test/cancel.test.js`.

## Regra (R11)
Uma transação:
1. `lockEvent(client, id)` (mesmo lock da compra: nenhuma compra entra "no meio" do cancelamento).
2. Evento de outro dono → tratado como inexistente (404). Status ≠ `published` → erro
   `Somente eventos publicados podem ser cancelados` (rascunho não é cancelado; cancelado é irreversível).
3. `UPDATE events SET status='cancelled', cancelled_at=now()`.
4. `UPDATE tickets SET status='refunded' WHERE event_id=$1 AND status='confirmed'` e
   `UPDATE tickets SET status='cancelled' WHERE event_id=$1 AND status='pending'`.
Commit. A transição é **imediata** (bem abaixo dos 10 s).

Resposta tardia do gateway: `applyGatewayResult` (F03) só altera ingressos `pending`; depois do cancelamento não há
pendentes no evento, então a resposta é descartada. Ingressos `declined` continuam `declined`.

Depois do cancelamento, sem código extra nas outras features: `listOnSale`/`getOnSale` deixam de retornar o evento
(sai da vitrine e da API), `purchase` responde `event_not_available` (API 404), `seatsFor` = 0, e `updateEvent`/`publishEvent`
(F02) recusam. A gestão mostra `#event-status` = `Cancelado` e não renderiza `#edit-form` nem `#publish-form`.

## Interface
- Seção `cancel` (ordem 90): para evento publicado, `<form id="cancel-form" method="post" action="/organizer/events/:id/cancel">`
  com botão "Cancelar evento" (`onsubmit` pede confirmação no navegador). Para cancelado: `<p id="cancelled-notice">Evento cancelado</p>`.
- `POST /organizer/events/:id/cancel` (`ownedEvent`) → 302 para a gestão; erro → 409 com a mensagem.

## Testes
`test/cancel.test.js`: confirmados → refunded, pendentes → cancelled, declined intocado; resposta tardia (cartão 0003 com
escala reduzida) não muda `cancelled`; cancelar rascunho/cancelado → erro; edição e publicação depois → rejeitadas;
`listOnSale` sem o evento; `purchase` → `event_not_available`; `seatsFor` = 0; organizador B → 404.

## Decisões durante a implementação
- **Registro da rota**: `src/web/cancel.js` acrescenta `POST /organizer/events/:id/cancel` ao `organizerRouter` (F02)
  em vez de criar um router próprio; `src/app.js` só ganha uma linha de import (menos conflito com F06/F08 na W5).
- **Resposta de erro (409)**: re-renderiza a página de gestão (`renderManagePage`, status 409) com a mensagem
  `Somente eventos publicados podem ser cancelados` na lista de erros, recarregando o evento — assim a página mostra o
  status atual (ex.: `Cancelado`, sem `cancel-form`). Evento inexistente/de outro dono: 404 via `ownedEvent`.
- **Seção `cancel` em rascunho**: não renderiza nada (só aparece para publicado ou cancelado).
- **`updated_at`**: o cancelamento também atualiza `events.updated_at` e `tickets.updated_at` das linhas alteradas.
- **Retorno do serviço**: `cancelEvent` devolve `{ ok: false, notFound: true }` para inexistente/outro dono (mesmo
  padrão de `publishEvent`), além de `{ ok: false, error }` e `{ ok: true, refunded, cancelled }` (contagens).
- **Charges pendentes no gateway** não são apagadas: o worker ainda entrega a resposta, que `applyGatewayResult`
  descarta por o ingresso não estar mais `pending` (coberto pelo teste de resposta tardia).
