# F09 — Integração e entrega · Contrato

## Pré-requisitos de ambiente
- **Clone limpo** do commit avaliado (na `main`), Docker, Node.js LTS, curl. Porta 3000 livre.

## Itens verificáveis

| Item | Como verificar | Esperado |
|---|---|---|
| C09-01 | `./scripts/up.sh && ./scripts/flow.sh; echo $?` | todas as verificações `ok`; código 0 |
| C09-02 | Na saída do fluxo, passo 14: check-in de C6 em E3 cancelado | `Evento cancelado` |
| C09-03 | Na saída do fluxo, passo 14: painel de E3 e status de T5 após 45 s | Confirmados 0, Pendentes 0, Check-ins 0, Vagas 0, Receita R$ 0,00, Estornados 1; T5 `cancelled` |
| C09-04 | Na saída do fluxo, passos 9–10: painel de E1 | Confirmados 3, Pendentes 0, Check-ins 0 → 1, Vagas 0, Receita R$ 350,00, Estornados 0 |
| C09-05 | Verificação manual na interface (navegador ou curl) dos passos visuais 5, 7 e 11 do Fluxo do avaliador | conforme o fluxo |
| C09-06 | README: `grep -E '^## ' README.md` | seções Como rodar, Endereços, Credenciais, Mapa dos artefatos, Decisões, Regras de entrega; links dos PRs das waves W4 e W5 |
| C09-07 | `node -e` lendo `docs/state.json`: toda feature `done` e `existsSync(report)` | verdadeiro para F01–F08 (F09 é registrada após esta avaliação) |
| C09-08 | `./scripts/gates.sh`; `./scripts/down.sh`; `curl -m 3 localhost:3000/health`; `docker ps --filter label=com.docker.compose.project=catraca -q`; `./scripts/up.sh` e login de A | gates 0; curl falha; lista vazia; sobe de novo e login `302` |

## Mapeamento critério → itens

| Critério (PRD) | Itens |
|---|---|
| F09-AC01 | C09-01, C09-05, C09-08 |
| F09-AC02 | C09-06 |
| F09-AC03 | C09-07 |
| X-F06-F09-01 | C09-02 |
| X-F07-F09-01 | C09-03 |
| X-F08-F09-01 | C09-04 |
