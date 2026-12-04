# PRD — Catraca MVP

> Fonte: brief da fundadora (regras R01–R13, gateway simulado e API de parceiros com contrato fixo).
> Este PRD divide o produto em features com ID, declara o que cada uma **provê** e **consome**,
> define o grafo de dependências, as waves e os critérios de aceite — inclusive os **cross-feature**,
> que provam que o que uma feature provê chega e funciona na que consome.

## 1. Visão

A Catraca vende ingressos para eventos pequenos (shows em bar, workshops, meetups). Organizadores
criam e operam eventos; participantes compram pela vitrine; parceiros compram pela API. O MVP precisa
que as regras valham **quando as features se encontram**: evento cancelado não deixa ninguém entrar,
estorno não conta como receita e a lotação nunca é ultrapassada, nem sob compras simultâneas.

## 2. Personas

| Persona | Como entra | O que faz |
|---|---|---|
| Visitante | sem login | vê a vitrine |
| Participante | cria a própria conta (nome, e-mail, senha) | entra, sai, compra, vê "Meus ingressos" |
| Organizador | conta vem da seed | cria e opera os próprios eventos |
| Parceiro | chave no cabeçalho `X-Api-Key` | lista eventos, compra e consulta ingressos pela API |

## 3. Glossário de status do ingresso

| Rótulo (UI) | Valor (API) | Quando |
|---|---|---|
| pendente | `pending` | compra criada, aguardando o gateway |
| confirmado | `confirmed` | gateway aprovou |
| recusado | `declined` | gateway recusou |
| cancelado | `cancelled` | estava pendente quando o evento foi cancelado |
| estornado | `refunded` | estava confirmado quando o evento foi cancelado |

Check-in não é status: é o campo `checkedIn` (coluna `checked_in_at`).

## 4. Features

| ID | Feature | Wave | Resumo |
|---|---|---|---|
| F01 | Plataforma e acesso | W1 | harness (subir/derrubar/gates), Docker, banco e migrações, seed, contas, sessão e guardas de papel |
| F02 | Eventos do organizador | W2 | criar, editar, publicar; página de gestão por evento; isolamento entre organizadores |
| F03 | Motor de vendas | W3 | ingressos, vagas, compra atômica, código, gateway simulado assíncrono |
| F04 | Vitrine e Meus ingressos | W4 | vitrine pública, compra pelo participante, "Meus ingressos" |
| F05 | API de parceiros | W4 | as três rotas do contrato fixo, autenticação por chave |
| F06 | Check-in | W5 | check-in por código na página de gestão |
| F07 | Cancelamento de evento | W5 | cancelamento irreversível, estorno/cancelamento de ingressos |
| F08 | Painel do evento | W5 | seis números na página de gestão |
| F09 | Integração e entrega | W6 | fluxo ponta a ponta automatizado, README final, critérios de sistema |

### 4.1 Provê / Consome

**F01 — Plataforma e acesso**
- Provê: `scripts/up.sh`, `scripts/down.sh`, `scripts/gates.sh`; `docker-compose.yml`; pool e helper de transação (`src/db.js`); runner de migrações (`src/migrate.js` + `src/migrations/*.sql`); seed idempotente (`src/seed.js`); tabela `users` e `sessions`; middleware de sessão (`req.user`); guardas `requireOrganizer` e `requireParticipant`; layout HTML (`src/web/layout.js`); cadastro, login e logout; `createApp()` com pontos de montagem de rotas.
- Consome: nada.

**F02 — Eventos do organizador**
- Provê: tabela `events` (status `draft|published|cancelled`); repositório `src/events/repo.js` (`createEvent`, `updateEvent`, `publishEvent`, `getOwnedEvent`, `listOwnedEvents`, `listOnSale`, `getOnSale`); validação de evento (R01); página de gestão `/organizer/events/:id` com **registro de seções** (`src/web/manage-sections.js`) e **ganchos de validação de edição** (`src/events/hooks.js`); isolamento por dono (R13).
- Consome: F01 (sessão, `requireOrganizer`, organizadores da seed, migrações, layout).

**F03 — Motor de vendas**
- Provê: tabelas `tickets` e `gateway_charges`; `src/sales/engine.js` (`purchase`, `seatsFor`, `getTicket`, `listTicketsByUser`, `applyGatewayResult`); gateway simulado `src/sales/gateway.js` e worker `src/sales/worker.js`; gancho de edição que rejeita lotação abaixo das vagas ocupadas (R03); preço congelado no ingresso.
- Consome: F01 (banco, migrações, transação); F02 (evento: status, lotação, preço; gancho de edição).

**F04 — Vitrine e Meus ingressos**
- Provê: `/` (vitrine), `/events/:id` (página do evento com compra), `POST /events/:id/purchase`, `/my/tickets`.
- Consome: F01 (cadastro/login do participante, layout); F02 (`listOnSale`, `getOnSale`); F03 (`purchase`, `seatsFor`, `listTicketsByUser`).

**F05 — API de parceiros**
- Provê: `GET /api/partner/events`, `POST /api/partner/events/:id/purchases`, `GET /api/partner/tickets/:id`; middleware de chave.
- Consome: F02 (`listOnSale`, `getOnSale`); F03 (`purchase`, `seatsFor`, `getTicket`).

**F06 — Check-in**
- Provê: seção de check-in na página de gestão; `POST /organizer/events/:id/checkin`; `src/checkin/service.js`.
- Consome: F02 (página de gestão, dono do evento); F03 (ingressos, código, status); F04 (ingressos vendidos na vitrine); F05 (ingressos vendidos pela API).

**F07 — Cancelamento de evento**
- Provê: `POST /organizer/events/:id/cancel`; `src/cancel/service.js`; bloqueio de edição/republicação de evento cancelado.
- Consome: F02 (status do evento, página de gestão, edição); F03 (transições de status, descarte de resposta tardia do gateway); F04 (vitrine deixa de oferecer o evento); F05 (API deixa de listar e de vender).

**F08 — Painel do evento**
- Provê: seção "Painel" na página de gestão; `src/panel/service.js` (`panelFor`).
- Consome: F02 (página de gestão, dono do evento); F03 (ingressos, preço congelado); F04 (vendas da vitrine); F05 (vendas da API).

**F09 — Integração e entrega**
- Provê: `scripts/flow.sh` (fluxo do avaliador automatizado na parte de API/estado); README final; verificação na main.
- Consome: F06, F07, F08 (e, transitivamente, todas).

## 5. Grafo de dependências

```mermaid
graph LR
  F01 --> F02
  F01 --> F03
  F01 --> F04
  F02 --> F03
  F02 --> F04
  F02 --> F05
  F02 --> F06
  F02 --> F07
  F02 --> F08
  F03 --> F04
  F03 --> F05
  F03 --> F06
  F03 --> F07
  F03 --> F08
  F04 --> F06
  F04 --> F07
  F04 --> F08
  F05 --> F06
  F05 --> F07
  F05 --> F08
  F06 --> F09
  F07 --> F09
  F08 --> F09
```

Arestas (provedor → consumidor) e o critério cross-feature que cobre cada uma:

| Aresta | Critério(s) |
|---|---|
| F01 → F02 | X-F01-F02-01 |
| F01 → F03 | X-F01-F03-01 |
| F01 → F04 | X-F01-F04-01 |
| F02 → F03 | X-F02-F03-01, X-F02-F03-02 |
| F02 → F04 | X-F02-F04-01 |
| F02 → F05 | X-F02-F05-01 |
| F02 → F06 | X-F02-F06-01 |
| F02 → F07 | X-F02-F07-01 |
| F02 → F08 | X-F02-F08-01 |
| F03 → F04 | X-F03-F04-01 |
| F03 → F05 | X-F03-F05-01 |
| F03 → F06 | X-F03-F06-01 |
| F03 → F07 | X-F03-F07-01 |
| F03 → F08 | X-F03-F08-01 |
| F04 → F06 | X-F04-F06-01 |
| F04 → F07 | X-F04-F07-01 |
| F04 → F08 | X-F04-F08-01 |
| F05 → F06 | X-F05-F06-01 |
| F05 → F07 | X-F05-F07-01 |
| F05 → F08 | X-F05-F08-01 |
| F06 → F09 | X-F06-F09-01 |
| F07 → F09 | X-F07-F09-01 |
| F08 → F09 | X-F08-F09-01 |

## 6. Waves

| Wave | Features | Modo | Pré-condição |
|---|---|---|---|
| W1 | F01 | sequencial | — |
| W2 | F02 | sequencial | F01 aprovada e na main |
| W3 | F03 | sequencial | F02 aprovada e na main |
| W4 | **F04 ∥ F05** | **paralela** (worktrees, um PR por feature) | F03 aprovada e na main |
| W5 | **F06 ∥ F07 ∥ F08** | **paralela** (worktrees, um PR por feature) | F04 e F05 aprovadas e na main |
| W6 | F09 | sequencial | F06, F07, F08 aprovadas e na main |

Regra de ouro do handoff: uma feature só começa quando tudo o que ela consome está **aprovado pelo avaliador e mergeado na main**.

## 7. Critérios de aceite

Convenção: `Fxx-ACnn` é critério da própria feature; `X-Fpp-Fcc-nn` é cross-feature (provedor `Fpp`, consumidor `Fcc`) e fica mapeado no contrato do consumidor. Cada critério cita as regras do brief que verifica.

### F01 — Plataforma e acesso
- **F01-AC01** Em um clone limpo, `./scripts/up.sh` sobe banco e aplicação, aplica migrações e roda a seed, sem outro passo; `http://localhost:3000/health` responde 200.
- **F01-AC02** `./scripts/down.sh` encerra tudo o que a subida iniciou: a porta 3000 não responde e `docker ps` não lista containers do projeto.
- **F01-AC03** Subir de novo depois de derrubar funciona sem erro, inclusive a seed (idempotente), e as credenciais da seed continuam válidas.
- **F01-AC04** `./scripts/gates.sh` roda testes automatizados (em container, sem portas fixas) e termina com código 0.
- **F01-AC05** Participante cria conta com nome, e-mail e senha, entra e sai; e-mail repetido e campos vazios são rejeitados com mensagem.
- **F01-AC06** A seed cria organizador A, organizador B e um participante, com as credenciais do README.
- **F01-AC07** Visitante que acessa `/organizer` é mandado ao login; participante recebe 403 sem dados (base de **R13**).
- **F01-AC08** `AGENTS.md` na raiz tem os comandos de subir, derrubar e gates, as regras do projeto e o mapa dos artefatos; `CLAUDE.md` aponta para ele.

### F02 — Eventos do organizador
- **F02-AC01** O organizador cria evento com nome, data/hora de início, local, lotação e preço em reais; o evento nasce **rascunho** (**R01**, **R02**).
- **F02-AC02** Data de início no passado é rejeitada ao criar e ao editar; lotação menor que 1, preço ≤ 0 e campos vazios são rejeitados (**R01**).
- **F02-AC03** Publicar muda o status para publicado; `listOnSale` retorna só eventos publicados e não cancelados (**R02**).
- **F02-AC04** Aumentar a lotação e mudar o preço de evento publicado é aceito (**R03**).
- **F02-AC05** Cada evento tem página de gestão em `/organizer/events/:id`, onde o organizador edita e publica (**R04**).
- **F02-AC06** Na lista da área de organizador cada organizador vê só os próprios eventos; o endereço de gestão de evento de outro organizador responde 404 sem nome, números ou ingressos (**R13**).
- **X-F01-F02-01** Organizador da seed entra e acessa a área; participante da seed e visitante não acessam `/organizer` nem `/organizer/events/:id` de nenhum evento (**R13**).

### F03 — Motor de vendas
- **F03-AC01** `purchase` cria um ingresso `pending` com código único de 8 caracteres e retorna sem esperar o gateway (**R06**, **R09**).
- **F03-AC02** O gateway simulado responde pelo final do cartão (0001 aprova 2–5 s; 0002 recusa 2–5 s; 0003 aprova 30–40 s; 0004 recusa 30–40 s; demais recusa 2–5 s) no modo padrão, sem nenhuma chave; cartão sem 16 dígitos é rejeitado antes de criar ingresso (**R08**).
- **F03-AC03** Aprovação deixa o ingresso `confirmed`; recusa deixa `declined` e libera a vaga (**R05**, **R08**).
- **F03-AC04** Vagas ocupadas = pendentes + confirmados; disponíveis = lotação − ocupadas, e zero em evento cancelado (**R05**).
- **F03-AC05** 30 compras simultâneas em evento de lotação 5 resultam em exatamente 5 sucessos e 25 `sold_out`, repetido em vários eventos novos (**R07**).
- **F03-AC06** O ingresso guarda o preço vigente no momento da compra; mudar o preço depois não altera ingressos existentes (**R03**).
- **F03-AC07** Resposta do gateway para ingresso que não está mais `pending` não muda o status (base de **R11**).
- **X-F01-F03-01** A subida padrão (F01) aplica as migrações do motor e liga o worker do gateway: após `./scripts/up.sh`, uma compra com cartão 0001 confirma sozinha em até 5 s (**R08**).
- **X-F02-F03-01** `purchase` só aceita evento publicado e não cancelado; rascunho ou inexistente resulta em `event_not_available` (**R02**).
- **X-F02-F03-02** Na página de gestão (F02), reduzir a lotação abaixo das vagas ocupadas é rejeitado com mensagem; igual ou acima é aceito (**R03**, **R05**).

### F04 — Vitrine e Meus ingressos
- **F04-AC01** A vitrine `/` é pública e lista cada evento à venda com nome, data, local, preço e vagas disponíveis (**R02**, **R05**).
- **F04-AC02** Participante logado compra na página do evento com o número do cartão; o ingresso nasce pendente e, com o cartão 0001, aparece confirmado em até 5 s ao recarregar (**R06**, **R08**).
- **F04-AC03** "Meus ingressos" mostra evento, status (rótulo em português) e código de cada ingresso do participante (**R09**).
- **F04-AC04** Sem vaga, a página do evento exibe **Ingressos esgotados** no lugar da compra, e uma tentativa de compra sem vaga responde com **Ingressos esgotados** (**R07**).
- **F04-AC05** Cartão sem 16 dígitos é rejeitado com mensagem e nenhum ingresso é criado; visitante é convidado a entrar para comprar (**R06**).
- **X-F01-F04-01** Uma conta criada pelo cadastro (F01) compra e vê o ingresso em "Meus ingressos"; outro participante não vê esse ingresso (**R09**).
- **X-F02-F04-01** Rascunho (F02) não aparece na vitrine e `/events/:id` dele responde 404; depois de publicado, aparece (**R02**).
- **X-F03-F04-01** Compra pendente (F03) reduz as vagas exibidas na vitrine; a recusa do gateway as devolve (**R05**, **R06**, **R08**).

### F05 — API de parceiros
- **F05-AC01** Sem `X-Api-Key` ou com chave inválida, as três rotas respondem 401 `{"error":"unauthorized"}`.
- **F05-AC02** `GET /api/partner/events` responde 200 com `id`, `name`, `startsAt`, `priceCents`, `availableSeats` (**R05**).
- **F05-AC03** `POST /api/partner/events/:id/purchases` responde 202 `{ticketId, code, status:"pending"}`; erros na ordem 422 `invalid_request` → 404 `event_not_available` → 409 `sold_out` (**R06**, **R07**).
- **F05-AC04** `GET /api/partner/tickets/:id` responde 200 `{ticketId, code, eventId, status, checkedIn}`; inexistente → 404 `ticket_not_found` (**R09**).
- **F05-AC05** Em duas rodadas, cada uma em evento novo de lotação 5, 30 compras simultâneas pela API resultam em exatamente 5×202 e 25×409 (**R07**).
- **X-F02-F05-01** Rascunho (F02) não aparece em `GET /api/partner/events` e a compra dele responde 404 `event_not_available`; publicado aparece com `priceCents` e `availableSeats` corretos (**R02**).
- **X-F03-F05-01** Ingresso de qualquer canal (F03) é consultável pela API; um cartão 0004 fica `pending` e ocupa vaga e, depois da recusa, fica `declined` e `availableSeats` volta a subir (**R05**, **R08**).

### F06 — Check-in
- **F06-AC01** O check-in exibe a mensagem exata da primeira situação verdadeira, na ordem de **R10**: *Ingresso inválido para este evento*, *Evento cancelado*, *Ingresso não confirmado*, *Ingresso já utilizado*, *Entrada liberada* (**R10**).
- **F06-AC02** *Entrada liberada* registra o check-in; a mesma entrada de novo resulta em *Ingresso já utilizado* (**R10**).
- **X-F02-F06-01** O check-in fica na página de gestão (F02) do evento e só o dono opera: organizador B que envia check-in para evento de A recebe 404 sem dados (**R04**, **R13**).
- **X-F03-F06-01** Código existente de outro evento (F03) resulta em *Ingresso inválido para este evento* (**R09**, **R10**).
- **X-F04-F06-01** Ingresso comprado na vitrine (F04) e confirmado resulta em *Entrada liberada* (**R10**).
- **X-F05-F06-01** Ingresso comprado pela API (F05) ainda pendente resulta em *Ingresso não confirmado*; após check-in de um confirmado, a API mostra `checkedIn: true` (**R10**).

### F07 — Cancelamento de evento
- **F07-AC01** O organizador cancela evento publicado; o cancelamento é irreversível: não pode ser editado nem republicado (**R11**).
- **F07-AC02** Ao cancelar, confirmados passam a estornados e pendentes a cancelados em até 10 s (**R11**).
- **F07-AC03** Resposta do gateway que chega depois do cancelamento não muda o status (**R11**).
- **X-F02-F07-01** A página de gestão (F02) do evento cancelado não oferece edição nem publicação, e um POST de edição é rejeitado (**R04**, **R11**).
- **X-F03-F07-01** Evento cancelado tem vagas disponíveis zero e `purchase` (F03) o recusa (**R05**, **R11**).
- **X-F04-F07-01** Evento cancelado sai da vitrine (F04) e a página dele não permite compra (**R11**).
- **X-F05-F07-01** Evento cancelado sai de `GET /api/partner/events` (F05), a compra responde 404 `event_not_available`, e ingressos comprados pela API ficam `refunded`/`cancelled` (**R11**).

### F08 — Painel do evento
- **F08-AC01** A página de gestão mostra Confirmados, Pendentes, Check-ins, Vagas disponíveis, Receita e Estornados com as definições de **R12**.
- **F08-AC02** Receita soma o preço vigente em cada compra confirmada, formatada em reais (ex.: R$ 350,00) (**R03**, **R12**).
- **X-F02-F08-01** O painel só aparece na página de gestão (F02) do dono do evento (**R13**).
- **X-F03-F08-01** Os números batem com o estado dos ingressos (F03): recusados e cancelados não contam; confirmados com check-in contam em Confirmados e Check-ins (**R05**, **R12**).
- **X-F04-F08-01** Vendas da vitrine (F04) entram no painel (**R12**).
- **X-F05-F08-01** Vendas da API (F05) entram no painel (**R12**).

### F09 — Integração e entrega
- **F09-AC01** `scripts/flow.sh` executa contra o produto no ar as verificações de API e estado do Fluxo do avaliador (passos 2, 4, 6–9, 12–16) e termina com código 0.
- **F09-AC02** O README tem Como rodar, Endereços, Credenciais, Mapa dos artefatos (com os PRs das waves paralelas) e Decisões.
- **F09-AC03** O arquivo de estado lista todas as features concluídas com o caminho do relatório mais recente, e todos os caminhos existem.
- **X-F06-F09-01** Na main integrada, check-in de ingresso de evento cancelado (F07) resulta em *Evento cancelado* ou a mensagem aparece no lugar do campo (**R10**, **R11**).
- **X-F07-F09-01** Na main integrada, após cancelar E3 (passos 12–14 do fluxo), o painel (F08) mostra Confirmados 0, Pendentes 0, Check-ins 0, Vagas 0, Receita R$ 0,00 e Estornados 1, e T5 continua `cancelled` 45 s depois (**R11**, **R12**).
- **X-F08-F09-01** Na main integrada, o painel de E1 após os passos 9–10 mostra Confirmados 3, Pendentes 0, Check-ins 1, Vagas 0, Receita R$ 350,00, Estornados 0 (**R03**, **R10**, **R12**).

### Rastreabilidade das regras

| Regra | Critérios |
|---|---|
| R01 | F02-AC01, F02-AC02 |
| R02 | F02-AC01, F02-AC03, F04-AC01, X-F02-F03-01, X-F02-F04-01, X-F02-F05-01 |
| R03 | F02-AC04, F03-AC06, X-F02-F03-02, F08-AC02, X-F08-F09-01 |
| R04 | F02-AC05, X-F02-F06-01, X-F02-F07-01 |
| R05 | F03-AC03, F03-AC04, F04-AC01, X-F02-F03-02, X-F03-F04-01, F05-AC02, X-F03-F05-01, X-F03-F07-01, X-F03-F08-01 |
| R06 | F03-AC01, F04-AC02, F04-AC05, F05-AC03, X-F03-F04-01 |
| R07 | F03-AC05, F04-AC04, F05-AC03, F05-AC05 |
| R08 | F03-AC02, F03-AC03, X-F01-F03-01, F04-AC02, X-F03-F04-01, X-F03-F05-01 |
| R09 | F03-AC01, F04-AC03, X-F01-F04-01, F05-AC04, X-F03-F06-01 |
| R10 | F06-AC01, F06-AC02, X-F03-F06-01, X-F04-F06-01, X-F05-F06-01, X-F06-F09-01, X-F08-F09-01 |
| R11 | F03-AC07, F07-AC01, F07-AC02, F07-AC03, X-F02-F07-01, X-F03-F07-01, X-F04-F07-01, X-F05-F07-01, X-F06-F09-01, X-F07-F09-01 |
| R12 | F08-AC01, F08-AC02, X-F03-F08-01, X-F04-F08-01, X-F05-F08-01, X-F07-F09-01, X-F08-F09-01 |
| R13 | F01-AC07, F02-AC06, X-F01-F02-01, X-F02-F06-01, X-F02-F08-01 |

## 8. Fora de escopo

- Deploy e qualquer ambiente além do local.
- Gateway de pagamento real, e-mail e notificações.
- App mobile e qualidade visual (nenhum critério avalia design).
- Cadastro de organizador pelo produto (organizadores vêm da seed).
- Mais de um ingresso por compra, mapa de assentos, cancelamento ou transferência de ingresso pelo participante.
- Atualização em tempo real (recarregar a página basta).
- Fuso horário configurável: o produto usa America/Sao_Paulo (−03:00) para entrada e exibição.
- Recuperação de senha, edição de perfil, paginação, busca.
- Múltiplas chaves de parceiro e gestão de parceiros (uma chave fixa por configuração).
