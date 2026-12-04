# F03 — Motor de vendas · Contrato

## Pré-requisitos de ambiente
- Produto no ar no commit avaliado (`./scripts/up.sh`) — modo padrão, sem variáveis extras. `BASE=http://localhost:3000`.
- Organizador A logado em `a.jar` (ver contrato F02). Eventos criados e publicados pela página de gestão (F02).
- CLI: `S="docker compose exec -T app node src/tools/sales.js"`.

## Itens verificáveis

| Item | Como verificar | Esperado |
|---|---|---|
| C03-01 | Evento publicado `EV` (lotação 2): `time $S purchase EV 4000000000000001` | JSON `ok:true`, ticket `status:"pending"`, `code` com 8 caracteres `[A-Z0-9]`; retorna em < 2 s |
| C03-02 | `$S ticket <id>` após 5 s | `status:"confirmed"` |
| C03-03 | Compra com `4000000000000002`; `$S seats EV` logo depois e após 6 s | primeiro `occupied` inclui o pendente; depois `declined` e `occupied` diminui (vaga liberada) |
| C03-04 | `$S purchase EV 123`; `$S purchase EV 4000000000000001 nao-e-email` | `invalid_request` nos dois; nenhum ingresso novo (`seats` inalterado) |
| C03-05 | Evento `EV2` lotação 1: compra com `…0003` → `pending`; `$S seats EV2` → `available 0`; nova compra | `sold_out` |
| C03-06 | Rascunho `ED`: `$S purchase ED 4000000000000001`; id inexistente `evt_nao_existe` | `event_not_available` nos dois |
| C03-07 | Preço congelado: com 1 confirmado a R$ 100,00 em `EV`, editar o preço para R$ 150,00 na gestão (F02) e comprar outro; `docker compose exec -T db psql -U catraca -c "select price_cents from tickets where event_id='EV' and status='confirmed'"` | `10000` e `15000` |
| C03-08 | R03 via F02: evento com 2 vagas ocupadas, POST de edição com `capacity=1` | `422` com `A lotação não pode ser menor que as vagas ocupadas`; com `capacity=2` e `capacity=3` → `302` |
| C03-09 | Resposta tardia descartada: `./scripts/gates.sh` inclui o teste `late gateway response does not change a non-pending ticket` | teste passa |
| C03-10 | Concorrência: `./scripts/gates.sh` inclui `test/sales-concurrency.test.js` (30 simultâneas × 5 eventos de lotação 5) | exatamente 5 sucessos por evento; código 0 |
| C03-11 | Perfis do gateway: teste `test/gateway.test.js` (finais 0001–0004 e outro, faixas em ms com escala 1) e `grep GATEWAY_DELAY_SCALE docker-compose.yml` | testes passam; compose padrão não define escala ≠ 1 nem chave de pagamento |
| C03-12 | Após `./scripts/up.sh` em volume novo (`./scripts/down.sh --volumes && ./scripts/up.sh`), criar/publicar evento e comprar com `…0001` via CLI | `confirmed` em ≤ 5 s sem nenhum passo extra (worker ativo) |

## Mapeamento critério → itens

| Critério (PRD) | Itens |
|---|---|
| F03-AC01 | C03-01 |
| F03-AC02 | C03-04, C03-11 |
| F03-AC03 | C03-02, C03-03 |
| F03-AC04 | C03-03, C03-05 |
| F03-AC05 | C03-10 |
| F03-AC06 | C03-07 |
| F03-AC07 | C03-09 |
| X-F01-F03-01 | C03-12 |
| X-F02-F03-01 | C03-06 |
| X-F02-F03-02 | C03-08 |
