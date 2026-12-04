# F04 — Vitrine e Meus ingressos · Spec

Wave W4 (paralela com F05). Consome F01 (cadastro/login, `requireParticipant`, layout), F02 (`listOnSale`, `getOnSale`),
F03 (`purchase`, `seatsFor`, `seatsForMany`, `listTicketsByUser`, `STATUS_LABELS`).
Critérios: F04-AC01…AC05, X-F01-F04-01, X-F02-F04-01, X-F03-F04-01.

## Arquivos
- `src/web/storefront.js` (router `storefrontRouter`, montado em `src/app.js`).
- `test/storefront.test.js`.
- Não altera `src/sales/*`, `src/events/*` nem a página de gestão.

## Rotas

| Método | Rota | Acesso | Comportamento |
|---|---|---|---|
| GET | `/` | público | **vitrine**: `<ul id="events">` com um `<li class="event-card" data-event-id="…">` por evento de `listOnSale()`: nome (link para `/events/:id`), data (dd/mm/aaaa hh:mm), local, preço (`R$ 100,00`) e `Vagas disponíveis: N` ou `Ingressos esgotados` quando N = 0. Sem eventos: "Nenhum evento à venda". |
| GET | `/events/:id` | público | evento de `getOnSale(id)`; inexistente/rascunho/cancelado → **404** "Evento não disponível". Mostra dados e `Vagas disponíveis: N`. Área de compra `#purchase`: se N = 0 → `<p id="sold-out">Ingressos esgotados</p>` **no lugar** do formulário; senão visitante → link "Entre para comprar" (`/login?next=/events/:id`); organizador → "Compras são feitas por participantes"; participante → `<form id="purchase-form" method="post" action="/events/:id/purchase">` com campo `cardNumber`. |
| POST | `/events/:id/purchase` | `requireParticipant` | chama `purchase({ eventId, userId, buyerEmail: user.email, cardNumber, channel: 'web' })`. Sucesso → 302 `/my/tickets`. `sold_out` → **409** com a página do evento exibindo `Ingressos esgotados`. `invalid_request` → **422** com `O número do cartão deve ter 16 dígitos`. `event_not_available` → **404**. |
| GET | `/my/tickets` | `requireParticipant` | "Meus ingressos": `<table id="my-tickets">` com uma linha `<tr class="ticket" data-ticket-id="…">` por ingresso de `listTicketsByUser(user.id)`: evento, data, **status em português** (`<td class="ticket-status">pendente</td>`), **código** (`<td class="ticket-code">K7Q2M9XA</td>`). Sem ingressos: "Você ainda não tem ingressos". |

Navegação no layout (F01): participante logado vê link "Meus ingressos".
O número do cartão aceita espaços digitados (removidos antes de validar); qualquer outro formato é inválido.

## Testes
`test/storefront.test.js`: vitrine pública (rascunho ausente, publicado presente), página 404 de rascunho, compra do participante
(pendente → confirmado com escala reduzida), Meus ingressos com evento/status/código, outro participante não vê, esgotado na página
e na tentativa (409), cartão inválido (422, nada criado), recusa devolve a vaga exibida, visitante não compra (302 login).
