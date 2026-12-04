# Template de relatório de avaliação

Arquivo: `docs/features/Fxx-nome/reports/AAAA-MM-DD-eval-NN.md` (NN sequencial por feature; um arquivo novo por avaliação; nunca editar depois do commit).

```markdown
# Avaliação Fxx — <nome da feature>

- Data: AAAA-MM-DD HH:MM (fuso)
- Commit avaliado: <sha completo> (branch <nome> | main)
- Ferramenta: Claude Code (subagente de contexto vazio, separado do implementador)
- Modelo: <id do modelo>
- Contrato: docs/features/Fxx-nome/contract.md
- Veredito geral: APROVADO | REPROVADO

## Itens

| Item | Veredito | Evidência (resumo) |
|---|---|---|
| Cxx-01 | PASS/FAIL | ... |

## Evidências

### Cxx-01 — <título>
Comando:
    <comando>
Saída:
    <saída relevante>

## Reprovações e observações
<o que falhou, como reproduzir; ou "nenhuma">
```
