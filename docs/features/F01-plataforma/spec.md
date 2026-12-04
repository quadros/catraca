# F01 — Plataforma e acesso · Spec

Wave W1. Consome: nada. Critérios: F01-AC01…AC08 (ver `docs/PRD.md`).

## Decisões técnicas

### Stack
- Node.js 20 (imagem `node:20-alpine`), Express 4, `pg` 8, PostgreSQL 16 (`postgres:16-alpine`).
- ES Modules. Sem bundler nem build: o código roda como está.
- HTML renderizado no servidor com tagged template `html` que escapa interpolações (`src/web/layout.js`).
  `raw(str)` marca HTML já seguro. `page({ title, user, body })` monta o layout com navegação.

### Harness
- `docker-compose.yml` com `name: catraca`, serviços `db` (healthcheck `pg_isready`) e `app`
  (`depends_on: db: condition: service_healthy`, porta `${CATRACA_PORT:-8787}:3000` (host 8787 por padrão), healthcheck em `/health`).
- O container `app` executa `node src/migrate.js && node src/seed.js && node src/server.js`.
- `scripts/up.sh`: `docker compose up -d --build --wait` e imprime os endereços. Falha se o app não ficar saudável.
- `scripts/down.sh`: `docker compose down --remove-orphans "$@"` (aceita `--volumes`).
- `scripts/gates.sh`: projeto Compose com nome único (`catraca-gates-<pid>`), arquivo
  `docker-compose.test.yml` (banco efêmero + container de testes, **sem portas no host**); roda
  `npm run check` (sintaxe de todos os `.js` com `node --check`) e `npm test` (`node --test`).
  Sai com o código do container de testes e sempre derruba o projeto com `-v`.
- Testes rodam com `GATEWAY_DELAY_SCALE=0.01` e `GATEWAY_POLL_MS=20` para não esperar 30 s.

### Banco
- `src/db.js`: `pool` (max 20), `query(text, params)`, `tx(fn)` (BEGIN/COMMIT/ROLLBACK com client dedicado).
- `src/migrate.js`: aplica `src/migrations/NNN_nome.sql` em ordem, dentro de transação, registrando em
  `schema_migrations(name, applied_at)`. Usa `pg_advisory_lock` para não correr duas vezes em paralelo.
- `001_platform.sql`: `users(id text pk, name, email unique, password_hash, role check in
  ('participant','organizer'), created_at)` e `sessions(id text pk, user_id fk, expires_at)`.

### Contas e sessão
- Senha com `crypto.scrypt` (sal aleatório de 16 bytes), formato `scrypt$<salt hex>$<hash hex>`.
- E-mail normalizado (trim + minúsculas). Validações do cadastro: nome, e-mail válido e senha (mín. 6) obrigatórios.
- Sessão: token aleatório de 32 bytes em cookie `sid` (`HttpOnly`, `SameSite=Lax`, `Path=/`), linha em
  `sessions` com validade de 7 dias. Middleware `session` preenche `req.user = {id,name,email,role}` ou `null`.
- Rotas: `GET/POST /signup` (campos `name`, `email`, `password`), `GET/POST /login` (`email`, `password`,
  `next` opcional), `POST /logout`. Após login: organizador → `/organizer`; participante → `next` ou `/`.
- Mensagens: `E-mail já cadastrado`, `E-mail ou senha inválidos`, `Informe nome, e-mail e senha (mínimo 6 caracteres)`.
  Erros de formulário respondem 422 com `<div id="form-errors">`.
- Guardas (`src/web/auth.js`):
  - `requireOrganizer`: sem usuário → 302 `/login?next=<url>`; papel diferente → 403 "Acesso restrito a organizadores", sem dados.
  - `requireParticipant`: sem usuário → 302 `/login?next=<url>`; papel diferente → 403 "Acesso restrito a participantes".
- `GET /organizer` provisório (substituído pela F02) atrás de `requireOrganizer`.
- `GET /health` → 200 `{"ok":true}` após `SELECT 1`.

### Seed (`src/seed.js`)
- Upsert por e-mail (`ON CONFLICT (email) DO UPDATE`), portanto idempotente:
  - Organizador A — `org.a@catraca.dev` / `catraca123` (nome "Organizadora A")
  - Organizador B — `org.b@catraca.dev` / `catraca123` (nome "Organizador B")
  - Participante — `participante@catraca.dev` / `catraca123` (nome "Participante Seed")

### Composição do app
- `src/app.js` exporta `createApp()`: `express.urlencoded`, cookie/sessão, `/health`, rotas de auth e a lista
  de routers das features (cada feature acrescenta seu `import` e `app.use`). Handler 404 e 500 em HTML.
- `src/server.js`: `createApp().listen(PORT)` e inicia workers registrados (o worker do gateway entra na F03).
- `src/config.js`: lê `PORT`, `DATABASE_URL`, `PARTNER_API_KEY`, `GATEWAY_DELAY_SCALE`, `GATEWAY_POLL_MS` com padrões.

### Testes
- `test/helpers.js`: `startServer()` (app em porta efêmera), `client(base)` com cookie jar e `redirect: 'manual'`,
  `uniqueEmail()`, `loginAs(email, password)`.
- `test/platform.test.js`: cadastro, login, logout, duplicidade, guardas, seed idempotente (rodar 2×).

## Fora desta feature
Eventos, compras e tudo das features seguintes.
