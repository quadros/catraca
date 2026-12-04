# F02 — Eventos do organizador · Spec

Wave W2. Consome F01 (sessão, `requireOrganizer`, seed, migrações, layout).
Critérios: F02-AC01…AC06, X-F01-F02-01.

## Modelo
`src/migrations/002_events.sql`:

```sql
events(
  id text pk,                       -- evt_xxxxxxxxxx
  organizer_id text not null references users(id),
  name text not null, venue text not null,
  starts_at timestamptz not null,
  capacity int not null check (capacity >= 1),
  price_cents int not null check (price_cents > 0),
  status text not null default 'draft' check (status in ('draft','published','cancelled')),
  created_at, updated_at, published_at, cancelled_at timestamptz
)
```
Índice em `(organizer_id)` e em `(status)`. O status `cancelled` é atribuído pela F07; esta feature já
trata `cancelled` como **não editável e não publicável**.

## Repositório `src/events/repo.js`
Objetos em camelCase: `{id, organizerId, name, venue, startsAt: Date, capacity, priceCents, status, createdAt, publishedAt, cancelledAt}`.

- `validateEventInput(form)` → `{values, errors[]}`. Campos do formulário: `name`, `venue`, `startsAt`
  (`datetime-local`, `AAAA-MM-DDTHH:MM`, interpretado em −03:00), `capacity` (inteiro), `price` (reais:
  aceita `150`, `150,00`, `150.00`, `1.500,00`). Erros:
  - `Informe o nome do evento`, `Informe o local`
  - `Informe uma data de início válida`, `A data de início precisa estar no futuro`
  - `A lotação deve ser um número inteiro maior ou igual a 1`
  - `O preço deve ser maior que zero`
- `createEvent(organizerId, values)` → status `draft`.
- `updateEvent(organizerId, id, values)` → em transação, `SELECT … FOR UPDATE` no evento; se cancelado →
  erro `Evento cancelado não pode ser editado`; roda os **validadores de edição** registrados
  (`src/events/hooks.js`) com `(client, event, values)`; qualquer mensagem retornada rejeita a edição.
- `publishEvent(organizerId, id)` → só de `draft` para `published`; caso contrário erro `Somente rascunhos podem ser publicados`.
- `getOwnedEvent(organizerId, id)` → evento ou `null` (inexistente e de outro dono são indistinguíveis).
- `listOwnedEvents(organizerId)`.
- `listOnSale()` / `getOnSale(id)` → só `status = 'published'` (publicado e não cancelado). Ordenados por `starts_at`.
- `lockEvent(client, id)` → `SELECT … FOR UPDATE` (usado por F03/F07).

## Extensões para as próximas features
- `src/events/hooks.js`: `registerEditValidator(fn)`, `runEditValidators(client, event, values)`.
- `src/web/manage-sections.js`: `registerSection({ id, order, render })`, `renderSections(ctx)`, onde
  `ctx = { event, user, notices }`. `render` é `async` e devolve HTML (string do `html`).
- `src/web/organizer.js` exporta:
  - `ownedEvent` — middleware: `requireOrganizer` + carrega `req.event` do dono ou responde **404**
    "Evento não encontrado" (sem nome, números ou ingressos).
  - `renderManagePage(req, res, { status = 200, notices = {} })` — renderiza a página de gestão com
    mensagens por seção (ex.: `notices.checkin = 'Entrada liberada'`).
  - `organizerRouter` (montado em `src/app.js`).

## Rotas (todas com `requireOrganizer`)
| Método | Rota | Comportamento |
|---|---|---|
| GET | `/organizer` | lista os eventos do organizador (nome com link para a gestão, data, status) + link "Novo evento" |
| GET | `/organizer/events/new` | formulário |
| POST | `/organizer/events` | cria (rascunho) → 302 para `/organizer/events/:id`; erro → 422 com `#form-errors` |
| GET | `/organizer/events/:id` | **página de gestão** (R04): dados, status (Rascunho/Publicado/Cancelado), formulário de edição (se não cancelado), botão Publicar (se rascunho), seções registradas |
| POST | `/organizer/events/:id` | edita → 302 para a gestão com `?ok=1`; erro → 422 na própria página com `#form-errors` |
| POST | `/organizer/events/:id/publish` | publica → 302; erro → 409 |

Elementos estáveis para avaliação: `#event-name`, `#event-status` (texto `Rascunho`, `Publicado` ou `Cancelado`),
`#edit-form`, `#publish-form`, `#form-errors`, `#events-list`.

## Isolamento (R13)
Todas as consultas filtram por `organizer_id = req.user.id`. Evento de outro dono → 404 idêntico ao inexistente.

## Testes
`test/events.test.js`: criação (rascunho), validações (data passada ao criar e editar, lotação, preço), publicação,
`listOnSale`, isolamento A×B (lista e URL direta), acesso de visitante e participante, aumento de lotação e mudança de preço.
