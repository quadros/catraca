# F08 — Painel do evento · Contrato

## Pré-requisitos de ambiente
- Produto no ar no commit avaliado (`./scripts/up.sh`), modo padrão. `BASE=API=http://localhost:3000`, `KEY` do README.
- A em `a.jar`, B em `b.jar`, participante novo em `u.jar`.
- Leitura do painel: `panel() { curl -b a.jar -s $BASE/organizer/events/$1 | grep -oE 'id="panel-[a-z]+">[^<]*' ; }`.

## Itens verificáveis

| Item | Como verificar | Esperado |
|---|---|---|
| C08-01 | Evento `E1` de A publicado (lotação 2, R$ 100,00), sem vendas: `panel E1` | Confirmados 0, Pendentes 0, Check-ins 0, Vagas disponíveis 2, Receita `R$ 0,00`, Estornados 0; rótulos presentes |
| C08-02 | `u.jar` compra na vitrine (F04) com `…0001`; logo depois `panel E1` | Pendentes 1, Vagas 1 |
| C08-03 | Após 5 s, `panel E1` | Confirmados 1, Pendentes 0, Receita `R$ 100,00` |
| C08-04 | Compra pela API (F05) com `…0004`; `panel E1` antes de 30 s | Pendentes 1, Vagas 0, Confirmados 1 |
| C08-05 | Após 45 s, `panel E1` | Pendentes 0, Vagas 1 (recusado não conta), Receita `R$ 100,00` |
| C08-06 | Compra pela API com `…0001` (confirmado, R$ 100,00); mudar preço para R$ 150,00 e lotação para 3 na gestão; compra pela API `…0001`; após 5 s `panel E1` | Confirmados 3, Pendentes 0, Vagas 0, Receita `R$ 350,00`, Estornados 0 |
| C08-07 | Check-in de um confirmado — via F06 se estiver na main, senão `docker compose exec -T db psql -U catraca -c "update tickets set checked_in_at=now() where id='<id>'"`; `panel E1` | Check-ins 1, Confirmados 3 |
| C08-08 | Estornado fora da receita — via F07 se estiver na main, senão `update tickets set status='refunded' where id='<id>'` em um confirmado de outro evento `E9`; `panel E9` | Estornados 1, Confirmados e Receita sem esse ingresso |
| C08-09 | Como B: `GET /organizer/events/<E1>` | `404`, sem `panel-` no corpo |
| C08-10 | `./scripts/gates.sh` | código 0, inclui `test/panel.test.js` |

## Mapeamento critério → itens

| Critério (PRD) | Itens |
|---|---|
| F08-AC01 | C08-01, C08-06, C08-07, C08-08 |
| F08-AC02 | C08-03, C08-06 |
| X-F02-F08-01 | C08-01, C08-09 |
| X-F03-F08-01 | C08-04, C08-05, C08-07, C08-08 |
| X-F04-F08-01 | C08-02, C08-03 |
| X-F05-F08-01 | C08-04, C08-06 |
| (regressão) | C08-10 |
