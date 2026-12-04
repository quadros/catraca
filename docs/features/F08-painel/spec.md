# F08 — Painel do evento · Spec

Wave W5 (paralela com F06 e F07). Consome F02 (página de gestão, `ownedEvent`, `registerSection`), F03 (`tickets`,
`price_cents` congelado, `seatsFor`), F04 e F05 (vendas dos dois canais entram sem distinção).
Critérios: F08-AC01, F08-AC02, X-F02-F08-01, X-F03-F08-01, X-F04-F08-01, X-F05-F08-01.

## Arquivos
- `src/panel/service.js` — `panelFor(eventId)`.
- `src/web/panel.js` — registra a seção; importado por `src/app.js`.
- `test/panel.test.js`.

## Definições (R12)
Uma consulta agregada sobre `tickets` do evento (todos os canais):

| Número | Definição | SQL |
|---|---|---|
| Confirmados | ingressos `confirmed`, inclusive com check-in | `count(*) filter (where status='confirmed')` |
| Pendentes | ingressos `pending` | `count(*) filter (where status='pending')` |
| Check-ins | `confirmed` com `checked_in_at` preenchido | `count(*) filter (where status='confirmed' and checked_in_at is not null)` |
| Vagas disponíveis | R05 | `seatsFor(eventId).available` (0 se cancelado) |
| Receita | soma do `price_cents` dos `confirmed` (preço vigente em cada compra) | `coalesce(sum(price_cents) filter (where status='confirmed'),0)` |
| Estornados | ingressos `refunded` | `count(*) filter (where status='refunded')` |

Recusados e cancelados não entram em nenhum número. Estorno nunca soma na receita.

## Interface
Seção `panel` (ordem 10, primeira da página) com `<dl id="panel">`; cada valor em um `<dd>` com id estável:
`#panel-confirmed`, `#panel-pending`, `#panel-checkins`, `#panel-available`, `#panel-revenue` (texto `R$ 350,00`),
`#panel-refunded`. Rótulos exatamente: Confirmados, Pendentes, Check-ins, Vagas disponíveis, Receita, Estornados.
Atualiza ao recarregar a página.

## Testes
`test/panel.test.js`: cenário do fluxo (3 confirmados a 100+100+150 → R$ 350,00), pendente e recusado, check-in (via SQL ou
serviço), estornado (via SQL, já que o cancelamento é da F07) fora da receita, canais web e partner, organizador B → 404.

## Decisões durante a implementação
- O `<section>` que envolve o painel usa `id="event-panel"` (sem o prefixo `panel-`), para que só os seis `<dd>`
  casem com `id="panel-[a-z]+"` (leitura do contrato) e cada `<dd>` contenha apenas o valor.
- Rótulos em `<dt>` (texto exato), valores em `<dd>`; Receita formatada com `formatBRL` (`R$ 1.234,56`).
- Check-in é contado só em ingresso `confirmed` com `checked_in_at` preenchido: um ingresso estornado/cancelado que
  tenha `checked_in_at` não conta em Check-ins (segue a SQL da tabela de definições).
- O painel aparece em qualquer status do evento (rascunho, publicado, cancelado); em evento cancelado, Vagas
  disponíveis = 0 via `seatsFor` (R05).
- Check-in (F06) e estorno/cancelamento (F07) são da mesma wave: os testes simulam esses estados via SQL.
