## Detalhes técnicos
- Remover rotas `catalogo.*`, `devolucoes.tsx`, `patio.tsx`, `cargas.index.tsx`, `cargas.nova.tsx`, `cargas.$id.tsx`; `dashboard.tsx` vira a tela Recebimento (rota `/recebimento`, `/dashboard` redireciona).
- Remover `catalogo.service.ts`, `devolucoes.service.ts`, `sync-job-context`, `sync-job-widget`, tool MCP `search-catalogo`; `cargas.$id` vira componente `CargaSheet`.
- Tabelas antigas (catálogo, devolucoes, devolucao_itens/fotos) ficam no banco sem uso, como foi feito com Troca e Avaria.
- Migração aditiva staged: em `notas_fiscais` adicionar `status_devolucao` (enum), `emitida_em`, `enviada_em`, `creditada_em`, `concluida_em`, `tipo_devolucao`, `motivo_codigo`. Aplicada ao aceitar o rascunho.
- Regras de transição do status da nota em `src/lib/notas-devolucao.ts` com testes em `src/test/`.
- Atualizar AGENTS.md, memória de direção do produto e roadmap.
