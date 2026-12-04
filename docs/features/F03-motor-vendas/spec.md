# F03 — Motor de vendas · Spec

Wave W3. Consome F01 (banco, transação, migrações, server) e F02 (eventos, `lockEvent`, ganchos de edição).
Critérios: F03-AC01…AC07, X-F01-F03-01, X-F02-F03-01, X-F02-F03-02.

O motor não tem tela nem rota HTTP própria: é a camada que a vitrine (F04) e a API (F05) chamam, e a
que check-in (F06), cancelamento (F07) e painel (F08) leem. Para inspeção existe a CLI `src/tools/sales.js`.

## Modelo — `src/migrations/003_sales.sql`

```sql
tickets(
  id text pk,                          -- tkt_xxxxxxxxxx
  event_id text not null references events(id),
  user_id text null references users(id),   -- null em compras de parceiro
  buyer_email text not null,
  channel text not null check (channel in ('web','partner')),
  code text not null unique,           -- 8 caracteres [A-HJ-NP-Z2-9]
  status text not null check (status in ('pending','confirmed','declined','cancelled','refunded')),
  price_cents int not null,            -- preço vigente no momento da compra (R03)
  checked_in_at timestamptz null,      -- usado pela F06
  created_at, updated_at timestamptz
)
gateway_charges(
  id text pk, ticket_id text unique references tickets(id),
  card_last4 text not null, outcome text check (outcome in ('approved','declined')),
  respond_at timestamptz not null, delivered_at timestamptz null, created_at timestamptz
)
```
Índices: `tickets(event_id, status)`, `tickets(user_id)`, `gateway_charges(respond_at) where delivered_at is null`.

## Motor — `src/sales/engine.js`

- `purchase({ eventId, userId = null, buyerEmail, cardNumber, channel })` →
  `{ ok: true, ticket }` ou `{ ok: false, error }`, com `error` em `invalid_request | event_not_available | sold_out`, nesta ordem:
  1. `buyerEmail` string com formato de e-mail e `cardNumber` string com exatamente 16 dígitos; senão `invalid_request`
     (nada é criado).
  2. Transação: `lockEvent(client, eventId)` (`SELECT … FOR UPDATE` na linha do evento). Inexistente ou status
     diferente de `published` → `event_not_available`.
  3. `occupied = count(*) where status in ('pending','confirmed')` (dentro da mesma transação, com a linha do
     evento travada). Se `occupied >= capacity` → `sold_out`.
  4. Insere ingresso `pending` com `price_cents = event.price_cents` e código único; registra a cobrança no gateway
     (`gateway.submitCharge(client, ticket, cardNumber)`) na **mesma transação**. Commit e retorno imediato.
- `seatsFor(eventId)` → `{ capacity, occupied, available }`; `available = 0` se cancelado (R05).
- `seatsForMany(eventIds)` → `Map(id → seats)` (para listagens).
- `getTicket(id)`, `getTicketByCode(code)` → objeto `{ id, eventId, userId, buyerEmail, channel, code, status, priceCents, checkedIn, checkedInAt, createdAt }`.
- `listTicketsByUser(userId)` → ingressos com `eventName` e `eventStartsAt`, mais recentes primeiro.
- `applyGatewayResult(ticketId, outcome)` → `UPDATE tickets SET status = confirmed|declined WHERE id = $1 AND status = 'pending'`.
  Retorna se mudou. **Ingresso que não está pendente não é alterado** (R11: resposta tardia é descartada).
- `src/sales/status.js`: `STATUS_LABELS = { pending:'pendente', confirmed:'confirmado', declined:'recusado', cancelled:'cancelado', refunded:'estornado' }`.

### Por que a lotação vale sob concorrência (R07)
Todas as operações que mudam vagas de um evento (compra, cancelamento, edição de lotação) começam com
`SELECT … FROM events WHERE id = $1 FOR UPDATE`. Compras do mesmo evento ficam serializadas: cada uma conta as vagas
já com as anteriores commitadas. A recusa do gateway só libera vaga (nunca ocupa), então não precisa do lock.
A prova é o teste `test/sales-concurrency.test.js`: 30 compras simultâneas (pool com várias conexões) em 5 eventos
novos de lotação 5 → exatamente 5 sucessos por evento; e o mesmo via HTTP na F05.

## Gateway simulado — `src/sales/gateway.js`
- `profileFor(cardNumber)` pelo final: `0001` aprova 2–5 s; `0002` recusa 2–5 s; `0003` aprova 30–40 s;
  `0004` recusa 30–40 s; outro final recusa 2–5 s.
- `submitCharge(client, ticket, cardNumber)`: sorteia o atraso dentro da faixa, multiplica por
  `GATEWAY_DELAY_SCALE` (padrão **1**; só os testes reduzem) e grava `respond_at = now() + atraso`.
  Só os 4 últimos dígitos são guardados.
- `deliverDue(handler, limit)`: em transação, `SELECT … WHERE delivered_at IS NULL AND respond_at <= now()
  FOR UPDATE SKIP LOCKED`, marca `delivered_at` e chama `handler(ticketId, outcome)` (o motor usa `applyGatewayResult`).
- Nenhuma chave nem serviço externo: é o modo padrão.

## Worker — `src/sales/worker.js`
`startGatewayWorker({ pollMs = GATEWAY_POLL_MS (padrão 250) })` → `stop()`. Iniciado por `src/server.js`
(e pelo `startServer` dos testes). Como as respostas ficam no banco, um restart do app não perde cobranças pendentes.

## R03 — gancho na edição (F02)
`src/sales/index.js` registra (`registerEditValidator`) um validador: se `values.capacity < occupied`, retorna
`A lotação não pode ser menor que as vagas ocupadas (N)`. Roda dentro da transação de `updateEvent`, com a linha do evento travada.

## CLI de inspeção — `src/tools/sales.js`
`node src/tools/sales.js purchase <eventId> <card> [email]` | `ticket <ticketId>` | `seats <eventId>` → imprime JSON.
Uso: `docker compose exec -T app node src/tools/sales.js …`.

## Testes
`test/sales.test.js` (fluxo, ordem de erros, preço congelado, resposta tardia descartada, R03 no update, gateway por final),
`test/sales-concurrency.test.js` (30 simultâneas × 5 eventos), `test/gateway.test.js` (perfis e faixas).
