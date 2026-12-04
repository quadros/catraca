# F06 — Check-in · Spec

Wave W5 (paralela com F07 e F08). Consome F02 (página de gestão, `ownedEvent`, `renderManagePage`, `registerSection`),
F03 (tabela `tickets`, `checked_in_at`, status), F04 e F05 (ingressos dos dois canais — nenhuma distinção no check-in).
Critérios: F06-AC01, F06-AC02, X-F02-F06-01, X-F03-F06-01, X-F04-F06-01, X-F05-F06-01.

## Arquivos
- `src/checkin/service.js` — `checkIn(eventId, rawCode)` → `{ result, message }`.
- `src/web/checkin.js` — registra a seção e a rota; importado por `src/app.js`.
- `test/checkin.test.js`.

## Regra (R10) — primeira situação verdadeira, nesta ordem
Em uma transação: `code = rawCode.trim().toUpperCase()`; `SELECT … FROM tickets WHERE code = $1 AND event_id = $2 FOR UPDATE`
e o status do evento.

| Ordem | Situação | `result` | Mensagem exata |
|---|---|---|---|
| 1 | código não existe ou é de outro evento | `invalid` | `Ingresso inválido para este evento` |
| 2 | evento cancelado | `event_cancelled` | `Evento cancelado` |
| 3 | ingresso não está `confirmed` | `not_confirmed` | `Ingresso não confirmado` |
| 4 | `checked_in_at` já preenchido | `already_used` | `Ingresso já utilizado` |
| 5 | nenhuma das anteriores | `ok` | `Entrada liberada` (grava `checked_in_at = now()`) |

O `FOR UPDATE` no ingresso impede dois check-ins simultâneos do mesmo código de liberarem duas entradas.

## Interface (página de gestão)
- Seção `checkin` (ordem 20) com `<form id="checkin-form" method="post" action="/organizer/events/:id/checkin">`, campo `code`.
  O campo continua disponível em evento cancelado; a lista acima vale (resultado `Evento cancelado`).
- `POST /organizer/events/:id/checkin` (middleware `ownedEvent` da F02: só o dono; outro organizador → 404 sem dados) →
  renderiza a página de gestão com status 200 e `<p id="checkin-result" data-result="ok">Entrada liberada</p>` na seção.

## Testes
`test/checkin.test.js`: as cinco mensagens na ordem (inclui código de outro evento e evento cancelado via SQL direto,
já que o cancelamento é da F07), segunda entrada → já utilizado, código minúsculo/espaços, ingresso de parceiro (canal
`partner`) e de vitrine (`web`), `checkedIn` refletido em `getTicket`, organizador B → 404.

## Decisões durante a implementação
- **Rota sem novo `app.use`**: `src/web/checkin.js` pendura `POST /organizer/events/:id/checkin` no `organizerRouter`
  (F02), já montado; em `src/app.js` entra só o import (menos conflito com F07/F08 em paralelo).
- **Código vazio** (só espaços) após a normalização → `Ingresso inválido para este evento`, sem consultar o banco.
- **Lock**: `SELECT … FROM tickets t JOIN events e … FOR UPDATE OF t` — trava só o ingresso e lê o status do evento
  na mesma consulta. O cancelamento (F07), que atualiza os ingressos, espera o lock e vice-versa.
- **Resultado** em `<p id="checkin-result" data-result="invalid|event_cancelled|not_confirmed|already_used|ok">` e
  o formulário segue disponível depois do envio (status HTTP 200 em todos os cinco resultados).
- **Ingresso recusado/cancelado/estornado** em evento não cancelado cai em "Ingresso não confirmado" (status ≠ `confirmed`).
