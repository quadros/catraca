# F06 — Check-in · Contrato

## Pré-requisitos de ambiente
- Produto no ar no commit avaliado (`./scripts/up.sh`), modo padrão. `BASE=http://localhost:3000`, `KEY` do README.
- Sessões: A em `a.jar`, B em `b.jar`, participante novo em `u.jar` (cadastro). Evento `E1` de A publicado, lotação 3.
- Check-in: `ci() { curl -b a.jar -s -d "code=$2" $BASE/organizer/events/$1/checkin | grep -o 'id="checkin-result"[^<]*<' ; }`.

## Itens verificáveis

| Item | Como verificar | Esperado |
|---|---|---|
| C06-01 | Página de gestão de `E1` como A | contém `checkin-form` |
| C06-02 | `u.jar` compra `E1` na vitrine com `…0001` (F04); após 5 s, código `C1` de Meus ingressos; `ci E1 C1` | `Entrada liberada` |
| C06-03 | `ci E1 C1` de novo | `Ingresso já utilizado` |
| C06-04 | Compra pela API (F05) com `…0004` → `C2` (pendente); `ci E1 C2` | `Ingresso não confirmado` |
| C06-05 | `ci E1 ZZZZZZZZ` | `Ingresso inválido para este evento` |
| C06-06 | Evento `E2` de B, comprado pela API (`…0001`) → `C3`; `ci E1 C3` (como A) | `Ingresso inválido para este evento` |
| C06-07 | Ingresso confirmado comprado pela API → `C4`; `ci E1 c4-em-minúsculas-com-espaços`; depois `GET /api/partner/tickets/<id>` | `Entrada liberada`; `"checkedIn":true` |
| C06-08 | Como B: `curl -b b.jar -s -w '%{http_code}' -d code=C1 $BASE/organizer/events/<E1>/checkin` | `404`, corpo sem `E1` e sem mensagem de check-in |
| C06-09 | Ordem com evento cancelado: `./scripts/gates.sh` inclui o teste `cancelled event takes precedence over status and usage` (evento cancelado via SQL: inválido continua inválido; confirmado/pendente/usado → `Evento cancelado`) | teste passa |
| C06-10 | `./scripts/gates.sh` | código 0, inclui `test/checkin.test.js` |

## Mapeamento critério → itens

| Critério (PRD) | Itens |
|---|---|
| F06-AC01 | C06-02, C06-03, C06-04, C06-05, C06-09 |
| F06-AC02 | C06-02, C06-03 |
| X-F02-F06-01 | C06-01, C06-08 |
| X-F03-F06-01 | C06-06 |
| X-F04-F06-01 | C06-02 |
| X-F05-F06-01 | C06-04, C06-07 |
| (regressão) | C06-10 |
