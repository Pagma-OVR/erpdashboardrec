## Detalhes técnicos
- Migração aditiva (aplicada ao aceitar o rascunho):
  - `cargas` (fornecedor, placa, motorista, tipo_veiculo, transportadora, doca, status enum, chegada_em, triagem_inicio_em, liberacao_doca_em, conferencia_inicio_em, conferencia_fim_em, saida_em, conferente_id, volumes, peso, criado_por, timestamps).
  - `notas_fiscais.carga_id` (nullable) + `canhoto_status`.
  - `devolucoes` (carga_id, nota_id, tipo total|parcial, motivo enum, observação) e `devolucao_itens` (produto_id, sku, descricao, quantidade) e `devolucao_fotos` (bucket privado).
  - `carga_eventos` gravado por trigger em cada mudança de status (auditoria).
  - GRANTs + RLS por usuário autenticado; índices em carga_id, status, chegada_em.
- Métricas calculadas numa view/função SQL por período para não carregar milhares de linhas no navegador.
- Serviços: `cargas.service.ts`, `devolucoes.service.ts`, `indicadores.service.ts`; rotas `patio`, `cargas.*`, `devolucoes.*`, `dashboard` reescrito.
- Remoção de `avarias.*`, `paletes.*`, serviços e tools MCP relacionadas; MCP ganha `list-cargas`.
- Testes de regra para o cálculo dos tempos e transições de status permitidas.

## Fora do escopo agora
- Agendamento prévio de cargas (fica para depois; a estrutura permite).
- Integração direta com ERP / SEFAZ (eventos de desacordo).
