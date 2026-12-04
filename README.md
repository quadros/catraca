# Catraca

MVP de venda de ingressos para eventos pequenos (shows em bar, workshops, meetups), construído **em modo agente** com SDD:
PRD → spec, plano e contrato por feature → implementação por agentes (com uma wave em paralelo) → **avaliação por um agente
separado do implementador** → integração por PRs.

## Como rodar

Pré-requisitos: **Docker** (Compose v2), **Git**, bash e curl. **Node.js LTS** só é usado pelo fluxo automatizado
(`scripts/flow.sh`); o produto, o banco e os testes rodam em containers.

| Ação | Comando | O que faz |
|---|---|---|
| **Subir** | `./scripts/up.sh` | constrói a imagem, sobe PostgreSQL + app, aplica migrações e roda a seed (idempotente); espera o healthcheck |
| **Derrubar** | `./scripts/down.sh` | encerra containers e rede do projeto (`--volumes` apaga também o banco) |
| **Gates** | `./scripts/gates.sh` | checagem de sintaxe + testes automatizados (`node --test`) em containers efêmeros, sem portas no host |
| Fluxo do avaliador | `./scripts/flow.sh` | com o produto no ar, executa por HTTP os passos 2–16 do Fluxo do avaliador (~2 min, atrasos reais do gateway) |

A partir de um clone limpo, `./scripts/up.sh` é o único passo. O modo padrão usa o **gateway simulado** e não precisa de
nenhuma chave de pagamento.

## Endereços

| | Endereço |
|---|---|
| Produto (`$WEB`) | http://localhost:8787 |
| API de parceiros (`$API`) | http://localhost:8787 (rotas `/api/partner/...`) |

A porta do host pode ser trocada com `CATRACA_PORT=9000 ./scripts/up.sh` (e o nome do projeto Compose com `COMPOSE_PROJECT_NAME`).

## Credenciais

| Papel | E-mail | Senha |
|---|---|---|
| Organizador A | `org.a@catraca.dev` | `catraca123` |
| Organizador B | `org.b@catraca.dev` | `catraca123` |
| Participante (seed) | `participante@catraca.dev` | `catraca123` |

**Chave de parceiro** (`$KEY`, cabeçalho `X-Api-Key`): `catraca-partner-key-2026`

```bash
curl -s -H "X-Api-Key: catraca-partner-key-2026" http://localhost:8787/api/partner/events
```

## Mapa dos artefatos

| Artefato | Onde |
|---|---|
| Porta de entrada dos agentes | [AGENTS.md](AGENTS.md) (o [CLAUDE.md](CLAUDE.md) aponta para ele) |
| PRD (features, provê/consome, grafo, waves, critérios, fora de escopo) | [docs/PRD.md](docs/PRD.md) |
| Estado do projeto | [docs/state.json](docs/state.json) |
| Template de relatório de avaliação | [docs/evaluation-template.md](docs/evaluation-template.md) |
| Harness | [scripts/up.sh](scripts/up.sh), [scripts/down.sh](scripts/down.sh), [scripts/gates.sh](scripts/gates.sh), [scripts/flow.sh](scripts/flow.sh) |
| Seed | [src/seed.js](src/seed.js) |

Cada feature tem uma pasta com `spec.md`, `plan.md`, `contract.md` e `reports/` (relatórios de avaliação):

| ID | Feature | Wave | Pasta | PR |
|---|---|---|---|---|
| F01 | Plataforma e acesso | W1 | [docs/features/F01-plataforma](docs/features/F01-plataforma) | [#1](https://github.com/quadros/catraca/pull/1) |
| F02 | Eventos do organizador | W2 | [docs/features/F02-eventos](docs/features/F02-eventos) | [#2](https://github.com/quadros/catraca/pull/2) |
| F03 | Motor de vendas | W3 | [docs/features/F03-motor-vendas](docs/features/F03-motor-vendas) | [#3](https://github.com/quadros/catraca/pull/3) |
| F04 | Vitrine e Meus ingressos | **W4 (paralela)** | [docs/features/F04-vitrine](docs/features/F04-vitrine) | [#4](https://github.com/quadros/catraca/pull/4) |
| F05 | API de parceiros | **W4 (paralela)** | [docs/features/F05-api-parceiros](docs/features/F05-api-parceiros) | [#5](https://github.com/quadros/catraca/pull/5) |
| F06 | Check-in | **W5 (paralela)** | [docs/features/F06-checkin](docs/features/F06-checkin) | [#7](https://github.com/quadros/catraca/pull/7) |
| F07 | Cancelamento de evento | **W5 (paralela)** | [docs/features/F07-cancelamento](docs/features/F07-cancelamento) | [#8](https://github.com/quadros/catraca/pull/8) |
| F08 | Painel do evento | **W5 (paralela)** | [docs/features/F08-painel](docs/features/F08-painel) | [#6](https://github.com/quadros/catraca/pull/6) |
| F09 | Integração e entrega | W6 | [docs/features/F09-integracao](docs/features/F09-integracao) | [#9](https://github.com/quadros/catraca/pull/9) |

### Waves paralelas

- **W4 — F04 ∥ F05:** [PR #4](https://github.com/quadros/catraca/pull/4) (commits de implementação 16:23:08–16:24:19 UTC) e
  [PR #5](https://github.com/quadros/catraca/pull/5) (16:23:30–16:24:29 UTC). Cada PR tem o primeiro commit anterior ao último do outro.
  Depois da implementação, cada PR ainda recebeu o commit do relatório de avaliação e o merge da `main`, que aparecem mais tarde na lista.
- **W5 — F06 ∥ F07 ∥ F08:** [PR #7](https://github.com/quadros/catraca/pull/7) (commits de implementação 16:32:00–16:33:00 UTC),
  [PR #8](https://github.com/quadros/catraca/pull/8) (16:31:55–16:33:18) e [PR #6](https://github.com/quadros/catraca/pull/6)
  (16:31:53–16:33:06). Os primeiros commits ficam todos antes dos últimos commits dos outros.

Cada feature paralela foi implementada por um agente próprio, em um `git worktree` e uma branch próprios, ao mesmo tempo.
Os conflitos de merge (imports em `src/app.js`) foram resolvidos no merge da `main` na branch, com os gates rodados de novo
antes de cada merge.

## Decisões

### Stack e por quê
**Node.js 20 + Express + PostgreSQL 16, HTML renderizado no servidor, tudo em Docker Compose.**
- A máquina do avaliador tem Node LTS e Docker: o produto roda em containers (só Postgres e a imagem `node:20-alpine`),
  sem build de front-end, e sobe com um comando.
- O PostgreSQL dá transações e locks de linha, que são a base da garantia de lotação (R07) e do cancelamento atômico (R11).
- HTML no servidor (template strings com escape) mantém as telas testáveis por `curl` e pelos testes, sem SPA.
- Só duas dependências de runtime (`express`, `pg`). Os testes usam `node:test` puro.

### Como R07 foi garantida sob concorrência
- Toda compra roda numa transação que começa com `SELECT … FROM events WHERE id = $1 FOR UPDATE`.
  Com a linha do evento travada, ela conta as vagas ocupadas (pendentes + confirmados), recusa com `sold_out` se não
  houver vaga e insere o ingresso pendente.
- Compras simultâneas do mesmo evento são **serializadas** pelo lock. Cada uma enxerga as anteriores já commitadas, então
  as vagas ocupadas nunca passam da lotação. Compras de eventos diferentes não se bloqueiam.
- Edição de lotação (R03) e cancelamento (R11) travam a mesma linha. Assim nenhuma compra entra no meio deles.
- **Prova:**
  - `test/sales-concurrency.test.js`: 30 compras simultâneas × 5 eventos novos de lotação 5, cada evento com exatamente
    5 sucessos e 5 ingressos no banco.
  - `test/partner-api.test.js`: o mesmo por HTTP, com 5×202 e 25×409 em várias rodadas.
  - `scripts/flow.sh`: a rajada do passo 15 em E4 e E5.
  - Avaliador da F05: rodou o comando `seq | xargs -P 30 | curl` do brief em eventos novos.
  - Os gates rodaram várias vezes durante o projeto, sempre verdes.

### Como a resposta assíncrona do gateway foi implementada
- O gateway simulado (`src/sales/gateway.js`) decide o resultado e o atraso pelo final do cartão (0001–0004 e demais,
  com as faixas do brief).
- Na **mesma transação da compra**, registra uma linha em `gateway_charges` com `respond_at = agora + atraso`. A compra
  responde imediatamente com `pending`.
- Um **worker** (`src/sales/worker.js`, iniciado com o servidor) busca a cada 250 ms as cobranças vencidas, com
  `FOR UPDATE SKIP LOCKED`, marca-as como entregues e aplica o resultado com
  `UPDATE tickets SET status = … WHERE id = $1 AND status = 'pending'`.
- Por isso, **resposta que chega depois do cancelamento não muda nada** (R11): o ingresso já não está pendente.
- Como o estado fica no banco, um restart do app não perde cobranças pendentes.
- O atraso tem um multiplicador `GATEWAY_DELAY_SCALE`, que vale 1 no modo padrão. Só os gates usam 0,01, para não
  esperar 30 s por teste.

### Como a avaliação foi isolada do implementador
- Cada feature foi avaliada por um **subagente novo do Claude Code, com contexto vazio**, diferente de quem implementou.
  - Nas features sequenciais, o implementador foi o agente principal.
  - Nas paralelas, cada uma teve seu próprio subagente implementador.
- O avaliador recebia só o repositório público, o SHA do commit e o caminho do relatório. Ele fazia um **clone limpo** em
  pasta própria, lia o `contract.md` e executava cada item (curl, scripts, docker, banco).
- O avaliador escrevia um relatório **novo**, com data, commit, ferramenta, modelo e veredito por item com evidência.
- Ele não podia alterar código, fazer commit ou push. O relatório era commitado sem edição (`eval(Fxx): …`) e nunca mais
  alterado: uma nova avaliação gera um arquivo novo.
- Na wave 5, os três avaliadores rodaram ao mesmo tempo, cada um com seu projeto Compose e sua porta (`COMPOSE_PROJECT_NAME`, `CATRACA_PORT`).
- Como os relatórios atestam cada feature no seu commit, a regressão entre features é coberta pelos gates, que rodaram
  na branch depois de cada merge da `main`, e pelo **Fluxo do avaliador** (`scripts/flow.sh`), rodado na `main`
  integrada a partir de um clone limpo (F09).

## Regras de entrega

- Um projeto por repositório: este repositório contém só a Catraca, com tudo na branch `main`.
- Os PRs das waves paralelas (#4 e #5 na W4; #6, #7 e #8 na W5) estão mergeados e continuam visíveis no GitHub, com a
  lista de commits. As branches podem ser apagadas depois do merge.
- Relatórios de avaliação não são alterados depois do commit que os criou
  (`git log --format="%h %ad" --date=iso -- docs/features/Fxx-*/reports/<arquivo>.md` mostra um único commit).
- O arquivo de estado ([docs/state.json](docs/state.json)) aponta para o relatório mais recente de cada feature.
