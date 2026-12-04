# F07 — Cancelamento de evento · Contrato

## Pré-requisitos de ambiente
- Produto no ar no commit avaliado (`./scripts/up.sh`), modo padrão. `BASE=API=http://localhost:8787`, `KEY` do README.
- A em `a.jar`, B em `b.jar`. Evento `E3` de A publicado (lotação 5, R$ 50,00).

## Itens verificáveis

| Item | Como verificar | Esperado |
|---|---|---|
| C07-01 | Gestão de `E3` como A | contém `cancel-form` |
| C07-02 | API: compra `E3` com `…0003` (`T5`) e logo depois com `…0001` (`T6`); esperar `T6` `confirmed`; antes de 30 s de `T5`, `POST /organizer/events/<E3>/cancel` | `302` |
| C07-03 | Imediatamente e até 10 s: `GET /api/partner/tickets/T6` e `…/T5` | `T6` `refunded`; `T5` `cancelled` |
| C07-04 | Passados 45 s da compra de `T5`: `GET /api/partner/tickets/T5` | continua `cancelled` |
| C07-05 | `GET /api/partner/events` | `E3` ausente |
| C07-06 | Compra de `E3` pela API | `404 {"error":"event_not_available"}` |
| C07-07 | Vitrine `GET /` e `GET /events/<E3>` | `E3` ausente da vitrine; página do evento `404`, sem `purchase-form` |
| C07-08 | Gestão de `E3` | `#event-status` = `Cancelado`; sem `edit-form`, `publish-form` e `cancel-form`; contém `Evento cancelado` |
| C07-09 | POST de edição (`/organizer/events/<E3>`) com dados válidos, POST de publicação e novo POST de cancelamento | edição `422` com `Evento cancelado não pode ser editado`; publicação `409`; cancelamento `409`; status continua `Cancelado` |
| C07-10 | Cancelar rascunho | `409` com `Somente eventos publicados podem ser cancelados` |
| C07-11 | Como B: `POST /organizer/events/<E3 ou outro evento de A>/cancel` | `404`; evento de A inalterado |
| C07-12 | Vagas zero: `docker compose exec -T app node src/tools/sales.js seats <E3>` | `available: 0` |
| C07-13 | `./scripts/gates.sh` | código 0, inclui `test/cancel.test.js` (com o teste de resposta tardia) |

## Mapeamento critério → itens

| Critério (PRD) | Itens |
|---|---|
| F07-AC01 | C07-02, C07-09, C07-10 |
| F07-AC02 | C07-03 |
| F07-AC03 | C07-04, C07-13 |
| X-F02-F07-01 | C07-01, C07-08, C07-09, C07-11 |
| X-F03-F07-01 | C07-12, C07-06 |
| X-F04-F07-01 | C07-07 |
| X-F05-F07-01 | C07-03, C07-05, C07-06 |
| (regressão) | C07-13 |
