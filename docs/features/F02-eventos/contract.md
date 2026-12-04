# F02 — Eventos do organizador · Contrato

## Pré-requisitos de ambiente
- Produto no ar no commit avaliado (`./scripts/up.sh`), `BASE=http://localhost:8787`.
- Sessões por cookie jar: `curl -c a.jar -d 'email=org.a@catraca.dev&password=catraca123' $BASE/login`
  (idem `b.jar` para `org.b@…`, `p.jar` para `participante@…`).
- Datas: `FUT` = data do mês seguinte em `AAAA-MM-DDTHH:MM`; `PAST` = ontem.

## Itens verificáveis

| Item | Como verificar | Esperado |
|---|---|---|
| C02-01 | Como A: `curl -b a.jar -s -o /dev/null -w '%{http_code} %{redirect_url}' -d "name=E1&venue=Bar&startsAt=$FUT&capacity=2&price=100,00" $BASE/organizer/events` | `302` para `/organizer/events/evt_…` |
| C02-02 | GET da página de gestão do evento criado | `200`, `#event-status` = `Rascunho`, contém `E1`, `#edit-form` e `#publish-form` |
| C02-03 | Criar com `startsAt=$PAST` | `422` contendo `A data de início precisa estar no futuro`; nenhum evento novo na lista |
| C02-04 | Criar com `capacity=0`, com `price=0` e com `name=` vazio | `422` com a mensagem correspondente de cada caso |
| C02-05 | Editar o evento com `startsAt=$PAST` (POST `/organizer/events/:id`) | `422` com `A data de início precisa estar no futuro` |
| C02-06 | Publicar (POST `/organizer/events/:id/publish`) e reabrir a gestão | `302`; `#event-status` = `Publicado`; publicar de novo → `409` |
| C02-07 | `listOnSale`: `docker compose exec -T app node -e "import('./src/events/repo.js').then(async m=>{console.log(JSON.stringify((await m.listOnSale()).map(e=>e.name)));process.exit(0)})"` antes e depois de publicar | rascunho ausente; publicado presente |
| C02-08 | Editar evento publicado: `capacity=5&price=150,00` (demais campos iguais) | `302`; a gestão mostra lotação 5 e preço R$ 150,00 |
| C02-09 | Como B: `GET /organizer` não contém `E1`; `GET /organizer/events/<id de E1>` | lista sem E1; `404` sem `E1`, sem lotação/preço |
| C02-10 | Como B: POST de edição e de publicação no evento de A | `404`; evento de A inalterado |
| C02-11 | Visitante e participante da seed: `GET /organizer` e `GET /organizer/events/<id de E1>` | visitante `302` para `/login…`; participante `403`; nenhum dos corpos contém `E1` |
| C02-12 | `./scripts/gates.sh` | código 0, inclui `test/events.test.js` |

## Mapeamento critério → itens

| Critério (PRD) | Itens |
|---|---|
| F02-AC01 | C02-01, C02-02 |
| F02-AC02 | C02-03, C02-04, C02-05 |
| F02-AC03 | C02-06, C02-07 |
| F02-AC04 | C02-08 |
| F02-AC05 | C02-02, C02-06, C02-08 |
| F02-AC06 | C02-09, C02-10 |
| X-F01-F02-01 | C02-01 (login de A da seed), C02-11 |
| (regressão) | C02-12 |
