## Objetivo

Deixar o Dashboard limpo e objetivo, com no máximo 8 cards, cada um representando uma informação única e acionável. Preservar layout, tipografia, cores e componentes (`StatCard`, `ChartCard`, gráficos, "Atenção hoje", "Últimas notas").

## Problemas atuais

Hoje há 11 cards e várias duplicidades:

- "Total de notas" e "Notas no mês" / "Notas hoje" medem o mesmo dado em janelas diferentes.
- "Média/mês (6m)" repete a informação já visível no gráfico "Devoluções por mês".
- "Devoluções este mês" == "Notas no mês" (uma nota fiscal de devolução é a mesma entidade).
- "Processos pendentes" soma canhotos + pagamentos + devoluções em andamento, contando o mesmo processo mais de uma vez (uma nota pode ter canhoto e pagamento vinculados).
- "Fornecedores" (total histórico) tem baixo valor operacional diário.

## Novo conjunto de cards (exatamente 8, em 2 linhas de 4)

Conceito: **1 processo = 1 nota fiscal**. Canhotos e pagamentos são atributos desse processo, não processos separados.

Linha 1 — Volume operacional:
1. **Notas hoje** — cadastradas hoje (`data_cadastro` = hoje). Icon `Calendar`.
2. **Notas no mês** — cadastradas no mês corrente. Icon `FileText`.
3. **Finalizadas no mês** — `status = finalizada` e `finalizada_em` no mês. Icon `CheckCircle2`.
4. **Em andamento** — notas com `status` diferente de `finalizada` (processos abertos, sem dupla contagem). Icon `RotateCcw`. Hint: "Processos abertos".

Linha 2 — Pendências específicas + contexto:
5. **Canhotos retidos** — `canhotos_retidos.status = 'pendente'`. Icon `Receipt`.
6. **Pagamentos pendentes** — `pagamentos.status = 'pendente'`. Icon `DollarSign`.
7. **Atrasadas > 7 dias** — notas em andamento cadastradas há mais de 7 dias (indicador de gargalo real, não redundante com "Em andamento"). Icon `AlertTriangle`. Hint: "Processos parados".
8. **Fornecedor com + ocorrências (mês)** — top fornecedor apenas do mês corrente, não histórico. Valor = nº de notas no mês; hint = nome. Icon `Building2`.

Removidos: "Total de notas", "Fornecedores" (total), "Devoluções este mês", "Média/mês (6m)", "Processos pendentes" (evita dupla contagem).

## Alterações técnicas

Arquivo único: `src/routes/_authenticated/dashboard.tsx`.

- Remover a primeira grid de 4 cards (Total/Fornecedores/Devoluções este mês/Média 6m).
- Substituir a segunda grid de 7 cards pelo conjunto acima em `grid gap-4 sm:grid-cols-2 lg:grid-cols-4` (2 linhas × 4).
- Ajustar o card "Fornecedor com + ocorrências" para calcular sobre `notas.filter(n => data_cadastro no mês)`.
- Adicionar cálculo `atrasadasSemana = devolucoesEmAndamento.filter(n => diasDesde(n.data_cadastro) > 7).length`.
- Remover imports não usados após a limpeza (`TrendingUp`, `Plus` mantém se ainda usado no header — sim, mantém).
- Não alterar seção "O que precisa da minha atenção hoje", gráficos, nem "Últimas notas cadastradas".
- Não alterar identidade visual (`StatCard`, `ChartCard`, tokens de cor).

## Validação

- `tsgo` limpo.
- Verificação visual: 8 cards em 2 linhas, sem métricas repetidas, layout preservado.
