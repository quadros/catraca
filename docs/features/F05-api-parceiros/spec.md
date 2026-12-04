# F05 — API de parceiros · Spec

Wave W4 (paralela com F04). Consome F02 (`listOnSale`, `getOnSale`) e F03 (`purchase`, `seatsFor`, `seatsForMany`, `getTicket`).
Critérios: F05-AC01…AC05, X-F02-F05-01, X-F03-F05-01. **Contrato fixo do brief: não pode mudar.**

## Arquivos
- `src/partner/api.js` (router `partnerRouter`, montado em `/api/partner` em `src/app.js`).
- `test/partner-api.test.js`.

## Autenticação
- Cabeçalho `X-Api-Key` comparado com `config.partnerApiKey` (env `PARTNER_API_KEY`, padrão `catraca-partner-key-2026`,
  documentado no README) com `crypto.timingSafeEqual`.
- Ausente ou diferente → `401 {"error":"unauthorized"}`. O middleware roda **antes** do parser de JSON do router, para que a
  chave seja verificada primeiro em qualquer rota sob `/api/partner`.

## Rotas

### `GET /api/partner/events` → 200
Array, um item por evento de `listOnSale()` (publicados e não cancelados), ordenado por data:
`{ "id", "name", "startsAt", "priceCents", "availableSeats" }`
- `startsAt`: ISO 8601 com offset −03:00, ex. `2026-12-05T21:00:00-03:00`.
- `priceCents`: preço atual em centavos (inteiro). `availableSeats`: `seatsFor().available` (R05).

### `POST /api/partner/events/:eventId/purchases` → 202
Corpo `{ "buyerEmail": string, "cardNumber": string }`. Ordem dos erros (após a chave):
1. Corpo inválido — JSON malformado, corpo não-objeto, campo faltando/não-string, e-mail mal formado ou cartão sem exatamente
   16 dígitos → `422 {"error":"invalid_request"}`.
2. Evento inexistente, rascunho ou cancelado → `404 {"error":"event_not_available"}`.
3. Sem vaga → `409 {"error":"sold_out"}`.
Sucesso: `202 { "ticketId", "code", "status": "pending" }`. Chama `purchase({ …, channel: 'partner', userId: null })`.
A resposta sai sem esperar o gateway (R06).

### `GET /api/partner/tickets/:ticketId` → 200
`{ "ticketId", "code", "eventId", "status", "checkedIn" }` para ingresso de qualquer canal; `checkedIn` booleano.
Inexistente → `404 {"error":"ticket_not_found"}`.

### Outros
Rota desconhecida sob `/api/partner` (com chave válida) → `404 {"error":"not_found"}`. Todas as respostas são JSON.

## Testes
`test/partner-api.test.js`: 401 nas três rotas (sem cabeçalho e chave errada), formato da listagem, rascunho fora, ordem dos
erros da compra (inclui JSON malformado), 202, consulta de ingresso de canal web e partner, `ticket_not_found`, pendente ocupa
vaga e recusa libera (cartão 0004 com escala reduzida), 30 compras HTTP simultâneas em 2+ eventos de lotação 5 → 5×202 + 25×409.

## Decisões durante a implementação
- **Corpo independente do `Content-Type`**: o router lê o corpo como JSON qualquer que seja o `Content-Type`
  (`express.json({ type: () => true })`). Assim um corpo que não é JSON (ex.: form-urlencoded, ou `curl -d` sem
  `-H Content-Type`) vira `422 invalid_request` em vez de ser ignorado silenciosamente.
- **Erros do parser → 422**: qualquer erro 4xx do body-parser (JSON malformado, corpo grande demais — limite padrão de
  100 kB —, charset não suportado) responde `422 {"error":"invalid_request"}`. Erros inesperados respondem
  `500 {"error":"internal_error"}` (mesmo formato do handler global de `/api/`).
- **Corpo válido apenas como objeto**: `[]`, `null`, string ou número no corpo → 422. `cardNumber` precisa ser string
  com exatamente 16 dígitos (número JSON é rejeitado); `buyerEmail` usa a mesma validação do motor (F03).
- **Chave vazia** (`X-Api-Key:` sem valor) é tratada como ausente → 401. A comparação usa SHA-256 dos dois lados antes do
  `timingSafeEqual`, para não vazar o tamanho da chave nem lançar erro com tamanhos diferentes.
- **JSON malformado em rota desconhecida** (com chave válida) responde 422, porque o parser roda antes do roteamento
  (ordem do plano: chave → parser → rotas → 404). Rota desconhecida com corpo legível ou sem corpo → `404 not_found`.
- **Ingresso do canal web nos testes**: como a F04 corre em paralelo, o teste cria o ingresso web chamando
  `purchase({ channel: 'web', userId })` do motor (F03) e o consulta pela API.
