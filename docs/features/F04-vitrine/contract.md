# F04 — Vitrine e Meus ingressos · Contrato

## Pré-requisitos de ambiente
- Produto no ar no commit avaliado (`./scripts/up.sh`), modo padrão. `BASE=http://localhost:3000`.
- Organizador A em `a.jar` cria/publica eventos pela gestão (F02). `FUT` = data do mês seguinte.
- Participante novo criado pelo cadastro (F01) em `u.jar`: `curl -c u.jar -d "name=Ana&email=ana+$RANDOM@ex.com&password=segredo1" $BASE/signup`.

## Itens verificáveis

| Item | Como verificar | Esperado |
|---|---|---|
| C04-01 | Criar rascunho `E1` (lotação 2, R$ 100,00). Deslogado: `curl -s $BASE/` e `curl -s -o /dev/null -w '%{http_code}' $BASE/events/<E1>` | vitrine não contém `E1`; `404` |
| C04-02 | Publicar `E1`; `curl -s $BASE/` | contém `E1`, `R$ 100,00`, `Vagas disponíveis: 2` |
| C04-03 | Deslogado: `curl -s $BASE/events/<E1>` | contém `Entre para comprar`, sem `purchase-form` |
| C04-04 | Como `u.jar`: `curl -b u.jar -s -o /dev/null -w '%{http_code} %{redirect_url}' -d cardNumber=4000000000000001 $BASE/events/<E1>/purchase`; logo depois `GET /my/tickets` | `302` → `/my/tickets`; linha com `E1`, `pendente` e código de 8 caracteres |
| C04-05 | Até 5 s depois, `GET /my/tickets` de novo | mesma linha com `confirmado` e mesmo código |
| C04-06 | Outro participante (seed, `p.jar`): `GET /my/tickets` | não contém o código do C04-04 |
| C04-07 | Compra com `cardNumber=123` | `422` com `O número do cartão deve ter 16 dígitos`; Meus ingressos sem linha nova |
| C04-08 | Compra com `…0002`; vitrine logo depois e após 6 s | `Vagas disponíveis` diminui com o pendente e volta depois da recusa; ingresso `recusado` em Meus ingressos |
| C04-09 | Esgotar `E1` (2 compras `…0003`); `GET /events/<E1>` como `u.jar` | contém `Ingressos esgotados`, sem `purchase-form`; vitrine mostra `Ingressos esgotados` |
| C04-10 | POST de compra em `E1` esgotado | `409` contendo `Ingressos esgotados` |
| C04-11 | Visitante: POST de compra | `302` para `/login…`; nada criado |
| C04-12 | `./scripts/gates.sh` | código 0, inclui `test/storefront.test.js` |

## Mapeamento critério → itens

| Critério (PRD) | Itens |
|---|---|
| F04-AC01 | C04-02 |
| F04-AC02 | C04-04, C04-05 |
| F04-AC03 | C04-04, C04-05 |
| F04-AC04 | C04-09, C04-10 |
| F04-AC05 | C04-03, C04-07, C04-11 |
| X-F01-F04-01 | C04-04, C04-06 |
| X-F02-F04-01 | C04-01, C04-02 |
| X-F03-F04-01 | C04-08 |
| (regressão) | C04-12 |
