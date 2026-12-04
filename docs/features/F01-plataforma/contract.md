# F01 — Plataforma e acesso · Contrato

Acordo entre implementador e avaliador. O avaliador executa cada item e registra PASS/FAIL com evidência.

## Pré-requisitos de ambiente
- Docker em execução; Git; bash; curl. Nenhuma outra instância do projeto usando a porta 3000.
- Executar a partir de um **clone limpo** do commit avaliado (`git clone <repo> /tmp/x && cd /tmp/x && git checkout <sha>`).
- `BASE=http://localhost:3000`.

## Itens verificáveis

| Item | Como verificar | Esperado |
|---|---|---|
| C01-01 | No clone limpo: `./scripts/up.sh; echo $?` e `curl -s -o /dev/null -w '%{http_code}' $BASE/health` | saída 0 e `200` |
| C01-02 | Login das 3 contas da seed: `curl -s -o /dev/null -w '%{http_code} %{redirect_url}' -d 'email=org.a@catraca.dev&password=catraca123' $BASE/login` (idem `org.b@…`, `participante@…`) | `302` para `/organizer` (A e B) e para `/` (participante) |
| C01-03 | Cadastro: `curl -c j -s -o /dev/null -w '%{http_code}' -d 'name=Ana&email=ana+<rnd>@ex.com&password=segredo1' $BASE/signup`; depois `curl -b j -s $BASE/` contém o nome; `curl -b j -X POST $BASE/logout`; `curl -b j -s $BASE/` não contém o nome | `302`; nome presente; após logout ausente |
| C01-04 | Cadastro repetido com o mesmo e-mail; cadastro com campos vazios | 422 contendo `E-mail já cadastrado`; 422 contendo `Informe nome, e-mail e senha` |
| C01-05 | Login com senha errada | 422 contendo `E-mail ou senha inválidos` |
| C01-06 | Visitante: `curl -s -o /dev/null -w '%{http_code} %{redirect_url}' $BASE/organizer`; participante da seed logado: `curl -b jp -s -o /dev/null -w '%{http_code}' $BASE/organizer` | `302` para `/login?next=…`; `403` |
| C01-07 | `./scripts/down.sh`; `curl -s -m 3 $BASE/health`; `docker ps --filter label=com.docker.compose.project=catraca -q` | curl falha (conexão recusada); lista vazia |
| C01-08 | `./scripts/up.sh` de novo; logs do app (`docker compose logs app`) sem erro na seed; login da seed (como C01-02) | sobe com 0; seed ok; `302` |
| C01-09 | `./scripts/gates.sh; echo $?` | testes executados (contagem > 0 na saída) e código 0 |
| C01-10 | `grep -E 'up.sh|down.sh|gates.sh' AGENTS.md`, seção "Mapa dos artefatos" presente; `CLAUDE.md` referencia `AGENTS.md` | presentes |

## Mapeamento critério → itens

| Critério (PRD) | Itens |
|---|---|
| F01-AC01 | C01-01 |
| F01-AC02 | C01-07 |
| F01-AC03 | C01-08 |
| F01-AC04 | C01-09 |
| F01-AC05 | C01-03, C01-04, C01-05 |
| F01-AC06 | C01-02 |
| F01-AC07 | C01-06 |
| F01-AC08 | C01-10 |
