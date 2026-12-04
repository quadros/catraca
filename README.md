# Catraca

MVP de venda de ingressos para eventos pequenos, construído em modo agente com SDD (PRD → spec/plano/contrato por feature → implementação → avaliação independente).

## Como rodar

Pré-requisitos: Docker (com Compose v2), Git, bash e curl. Node.js LTS só é usado pelo script de fluxo (`scripts/flow.sh`); o produto roda inteiro em containers.

| Ação | Comando |
|---|---|
| Subir (banco + app, migrações e seed) | `./scripts/up.sh` |
| Derrubar tudo o que a subida iniciou | `./scripts/down.sh` (`--volumes` apaga também o banco) |
| Gates (sintaxe + testes automatizados) | `./scripts/gates.sh` |

## Endereços

| | Endereço |
|---|---|
| Produto (`$WEB`) | http://localhost:8787 |
| API de parceiros (`$API`) | http://localhost:8787 (rotas em `/api/partner/...`) |

A porta do host pode ser trocada com `CATRACA_PORT=9000 ./scripts/up.sh`.

## Credenciais

| Papel | E-mail | Senha |
|---|---|---|
| Organizador A | `org.a@catraca.dev` | `catraca123` |
| Organizador B | `org.b@catraca.dev` | `catraca123` |
| Participante (seed) | `participante@catraca.dev` | `catraca123` |
| Chave de parceiro (`$KEY`, cabeçalho `X-Api-Key`) | `catraca-partner-key-2026` | |

## Mapa dos artefatos

- Agentes: [AGENTS.md](AGENTS.md) (o [CLAUDE.md](CLAUDE.md) aponta para ele)
- PRD: [docs/PRD.md](docs/PRD.md)
- Features: [docs/features/](docs/features/) (cada pasta com `spec.md`, `plan.md`, `contract.md` e `reports/`)
- Estado do projeto: [docs/state.json](docs/state.json)
