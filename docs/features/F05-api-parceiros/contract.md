# F05 — API de parceiros · Contrato

## Pré-requisitos de ambiente
- Produto no ar no commit avaliado (`./scripts/up.sh`), modo padrão. `API=http://localhost:3000`, `KEY` = chave do README
  (`catraca-partner-key-2026`).
- Organizador A em `a.jar` cria/publica eventos pela gestão (F02). `H=(-H "X-Api-Key: $KEY")`.

## Itens verificáveis

| Item | Como verificar | Esperado |
|---|---|---|
| C05-01 | Sem cabeçalho e com `X-Api-Key: errada` nas três rotas (`GET /api/partner/events`, `POST /api/partner/events/<id>/purchases`, `GET /api/partner/tickets/x`) | `401` e corpo exatamente `{"error":"unauthorized"}` nas 6 chamadas |
| C05-02 | Rascunho `E1` (lotação 2, R$ 100,00): `curl -s -H "X-Api-Key: $KEY" $API/api/partner/events` | `E1` ausente |
| C05-03 | Publicar `E1` e listar de novo | item com `id`, `name:"E1"`, `startsAt` ISO com offset, `priceCents:10000`, `availableSeats:2` |
| C05-04 | Compra em rascunho e em `evt_inexistente` | `404 {"error":"event_not_available"}` |
| C05-05 | Compra em `E1` com `{"buyerEmail":"t2@example.com","cardNumber":"4000000000000004"}` | `202 {"ticketId":"…","code":"XXXXXXXX","status":"pending"}`; listagem mostra `availableSeats:1` |
| C05-06 | `GET /api/partner/tickets/<ticketId>` | `200` com `ticketId`, `code`, `eventId`, `status:"pending"`, `checkedIn:false` |
| C05-07 | Corpos inválidos: `cardNumber:"123"`; sem `buyerEmail`; `buyerEmail:"x"`; JSON malformado; e `cardNumber:"123"` em evento inexistente | `422 {"error":"invalid_request"}` em todos (ordem: corpo antes de evento) |
| C05-08 | Esgotar `E1` com mais uma compra `…0003`; nova compra | `409 {"error":"sold_out"}`; `availableSeats:0` |
| C05-09 | Após 45 s da compra `…0004` (C05-05): consultar o ingresso e a listagem | `status:"declined"`; `availableSeats` volta a `1` |
| C05-10 | `GET /api/partner/tickets/tkt_nao_existe` | `404 {"error":"ticket_not_found"}` |
| C05-11 | Ingresso comprado na vitrine (canal web — se F04 ainda não estiver na main, via `docker compose exec -T app node src/tools/sales.js purchase <id> 4000000000000001 x@ex.com`) consultado pela API | `200` com o mesmo `code` e `status` coerente |
| C05-12 | Rajada (2 rodadas, eventos novos de lotação 5): `seq 30 \| xargs -P 30 -I{} curl -s -o /dev/null -w "%{http_code}\n" -X POST "$API/api/partner/events/$E/purchases" -H "X-Api-Key: $KEY" -H "Content-Type: application/json" -d '{"buyerEmail":"carga{}@example.com","cardNumber":"4000000000000001"}' \| sort \| uniq -c` | exatamente `5 202` e `25 409` em cada rodada |
| C05-13 | `./scripts/gates.sh` | código 0, inclui `test/partner-api.test.js` |

## Mapeamento critério → itens

| Critério (PRD) | Itens |
|---|---|
| F05-AC01 | C05-01 |
| F05-AC02 | C05-03 |
| F05-AC03 | C05-04, C05-05, C05-07, C05-08 |
| F05-AC04 | C05-06, C05-10 |
| F05-AC05 | C05-12 |
| X-F02-F05-01 | C05-02, C05-03, C05-04 |
| X-F03-F05-01 | C05-05, C05-09, C05-11 |
| (regressão) | C05-13 |
