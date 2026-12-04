# F09 — Integração e entrega · Spec

Wave W6. Consome F06, F07, F08 (e, por elas, todas as anteriores) já integradas na `main`.
Critérios: F09-AC01…AC03, X-F06-F09-01, X-F07-F09-01, X-F08-F09-01.

## `scripts/flow.sh` + `scripts/flow.mjs`
Automatiza, contra o produto no ar (`BASE`/`API` padrão `http://localhost:8787`, `KEY` padrão do README), os passos do
Fluxo do avaliador verificáveis por HTTP. Node.js LTS puro (`fetch`), sem dependências; o `flow.sh` só chama
`node scripts/flow.mjs`. Usa formulários e cookies como um navegador faria (login, criação, publicação, edição, check-in,
cancelamento) e a API de parceiros. Cada verificação imprime `ok`/`FALHOU` com o valor observado; termina com código ≠ 0 se
alguma falhar. Leva ~2 min (espera os cartões lentos de verdade, no modo padrão).

Passos cobertos: 2 (rascunho fora da vitrine e da API), 3 (data de ontem rejeitada), 4 (publicado aparece, `availableSeats 2`,
`priceCents 10000`), 5 (participante novo compra na vitrine, pendente → confirmado ≤ 5 s em Meus ingressos), 6–8 (0004 pendente,
`sold_out`, vitrine esgotada, recusa após ~35 s, T3 confirmado), 9 (lotação 1 rejeitada; preço/lotação aceitos; painel E1),
10 (mensagens de check-in; Check-ins 1), 11 (isolamento de B, participante e visitante; C3 inválido em E1), 12–14
(cancelamento de E3, `refunded`/`cancelled` ≤ 10 s, `cancelled` após 45 s, `Evento cancelado` no check-in, painel de E3),
15 (rajada 30× em E4 e E5 → 5×202 + 25×409; painel Confirmados 5, Vagas 0), 16 (401, 422, 404).

## README final
Seções: Como rodar, Endereços, Credenciais, Mapa dos artefatos (com links dos PRs das waves paralelas), Decisões (stack,
R07 sob concorrência, gateway assíncrono, isolamento da avaliação) e Regras de entrega.

## Estado
`docs/state.json` com todas as features `done` e o caminho do relatório mais recente de cada uma (caminhos existentes).
