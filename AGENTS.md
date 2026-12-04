# AGENTS.md — porta de entrada dos agentes

Leia isto antes de qualquer tarefa neste repositório. Ferramentas que leem outro arquivo
(`CLAUDE.md`) apontam para cá.

## Comandos

| Ação | Comando | Observações |
|---|---|---|
| Subir tudo (com seed) | `./scripts/up.sh` | Docker Compose, projeto `catraca`; produto e API em `http://localhost:8787` |
| Derrubar tudo | `./scripts/down.sh` | encerra containers e rede do projeto (o volume do banco fica) |
| Gates | `./scripts/gates.sh` | sintaxe + testes automatizados em containers isolados, sem portas no host; pode rodar em paralelo em vários worktrees |
| Fluxo do avaliador (API) | `./scripts/flow.sh` | exige o produto no ar (`up.sh`); entregue pela F09 |
| Zerar o banco | `./scripts/down.sh --volumes` | apaga o volume; a próxima subida recria e semeia |

Requisitos na máquina: Docker, Git, Node.js LTS (só para tooling opcional; o produto roda em container), bash e curl.

## Regras do projeto

1. **Fonte da verdade**: `docs/PRD.md` (features, dependências, waves, critérios) e, por feature,
   `docs/features/Fxx-*/spec.md`, `plan.md`, `contract.md`. Não invente comportamento fora deles; se
   faltar algo, registre a decisão na spec da feature.
2. **Handoff**: uma feature só começa quando tudo o que ela consome está aprovado e na `main`.
3. **Uma feature por branch** (`feat/Fxx-nome`) e **um PR por feature**. Commits pequenos e frequentes.
4. **Quem implementa não avalia.** A avaliação é feita por um agente de contexto vazio, contra o
   `contract.md`, e gera um relatório novo em `docs/features/Fxx-*/reports/`. **Relatórios nunca são
   editados depois de commitados**: uma reavaliação gera outro arquivo.
5. **Estado**: `docs/state.json` registra status e relatório mais recente de cada feature. Atualize-o
   ao mudar o status de uma feature.
6. **Gates verdes antes de abrir PR**: `./scripts/gates.sh` precisa passar.
7. **Não altere o contrato fixo** da API de parceiros nem os textos exatos das mensagens do brief
   (check-in, "Ingressos esgotados", códigos de erro).
8. **Agentes em paralelo** não rodam `up.sh` (porta 8787 é única); usem `gates.sh`, que é isolado.
9. `desafio.md` não é versionado.

## Arquitetura (resumo)

- Node.js 20 + Express, HTML renderizado no servidor (template strings com escape), PostgreSQL 16.
- ES Modules (`"type": "module"`). Dependências de runtime: `express`, `pg`. Testes com `node:test`.
- `src/app.js` cria o app; `src/server.js` sobe HTTP e o worker do gateway.
- Migrações SQL numeradas em `src/migrations/` (aplicadas por `src/migrate.js`, registradas em `schema_migrations`).
- Página de gestão do evento: `src/web/organizer.js`; features adicionam seções em
  `src/web/manage-sections.js` e validações de edição em `src/events/hooks.js`.
- Dinheiro em centavos (inteiro). Datas em `timestamptz`; entrada e exibição em −03:00.
- IDs string com prefixo (`usr_`, `evt_`, `tkt_`, `chg_`).
- Concorrência (R07): toda compra trava a linha do evento (`SELECT … FOR UPDATE`) na transação que
  conta vagas e insere o ingresso. Cancelamento e edição de lotação travam a mesma linha.
- Gateway simulado: cada cobrança vira linha em `gateway_charges` com `respond_at`; o worker entrega
  as respostas vencidas e o motor só muda ingresso que ainda está `pending`.
- Variáveis: `DATABASE_URL`, `PORT` (3000 dentro do container; no host, `CATRACA_PORT`, padrão 8787), `PARTNER_API_KEY` (padrão documentado no README),
  `GATEWAY_DELAY_SCALE` (1 no modo padrão; testes usam valor menor), `GATEWAY_POLL_MS`.

## Mapa dos artefatos

| Artefato | Caminho |
|---|---|
| PRD | `docs/PRD.md` |
| Features (spec, plano, contrato, relatórios) | `docs/features/F01-plataforma/` … `docs/features/F09-integracao/` |
| Relatórios de avaliação | `docs/features/Fxx-*/reports/*.md` |
| Template de relatório | `docs/evaluation-template.md` |
| Estado do projeto | `docs/state.json` |
| Harness | `scripts/up.sh`, `scripts/down.sh`, `scripts/gates.sh`, `scripts/flow.sh` |
| Seed | `src/seed.js` |
| README | `README.md` |
