## Objetivo

Refatorar o módulo **Troca e Avaria** para ser um controle operacional de pendências (não estoque), e introduzir um novo módulo **Catálogo de Produtos** como fonte oficial de consulta de produtos para toda a aplicação, com arquitetura preparada para múltiplas origens de sincronização (Excel, CSV, API, ERP).

## Escopo

### 1. Catálogo de Produtos (novo módulo)

**Banco de dados** (nova migration):

- `produtos_catalogo`: `sku`, `descricao`, `ean`, `dun`, `categoria`, `unidade`, `codigo_fornecedor_origem`, `nome_fornecedor_origem`, `fornecedor_id` (FK oficial), `ativo`, `atributos` (JSONB para extensão futura), `criado_por`, `created_at`, `updated_at`.
- `produto_codigos`: tabela auxiliar (`produto_id`, `tipo` [ean|dun|outros], `codigo`) — permite múltiplos códigos de barras por produto e busca rápida por qualquer um.
- `produto_origens_sync`: registro das origens/lotes de sincronização (`tipo` [manual|excel|csv|api|erp], `descricao`, `executado_em`, `total_registros`, `total_novos`, `total_atualizados`).
- `fornecedores_conciliacao`: mapeia `nome_origem` / `codigo_origem` → `fornecedor_id` oficial; usada durante sync para evitar duplicatas.
- Índices: `sku`, `ean`, `dun`, `descricao` (trigram/unaccent) para busca instantânea.
- RLS: leitura por `authenticated`; escrita restrita ao `criado_por` + admin.
- GRANTs completos (`authenticated`, `service_role`).

**Serviços** (`src/services/catalogo/`):

- `produtos.service.ts`: `listar`, `buscar(termo)` (procura em EAN/DUN/SKU/descrição, unaccent + lower), `obterPorCodigo`, `criar`, `atualizar`, `desativar`.
- `sync.service.ts`: interface `FonteSync` com `importar(): ProdutoImportado[]`; adaptadores iniciais: `fonteBaseAtual` (usa dados já existentes de produtos), stubs para `fonteExcel`, `fonteCsv`, `fonteApi`, `fonteErp`. Serviço `executarSync(fonte)` centraliza upsert + histórico.
- `fornecedores-conciliacao.service.ts`: `conciliar(nomeOrigem, codigoOrigem)` → retorna `fornecedor_id` via código, mapeamento manual, ou normalização (usa `normalizarFornecedor` de `src/lib/notas.ts`). Nunca cria fornecedor automaticamente sem confirmação.

**Rotas** (`src/routes/_authenticated/catalogo.*`):

- `catalogo.index.tsx`: listagem com busca (SKU/EAN/DUN/descrição), filtros de categoria/fornecedor/ativo, paginação.
- `catalogo.$id.tsx`: detalhe do produto (códigos, origens, edição, desativar).
- `catalogo.sincronizar.tsx`: painel de sincronização (executar, ver histórico, resolver conciliações pendentes).

**Sidebar**: adicionar item "Catálogo de Produtos".

### 2. Refactor de Troca e Avaria (ocorrências)

**Banco** (nova migration, altera `avarias`):

- Adicionar colunas: `produto_id` (FK opcional para `produtos_catalogo`), `sku`, `ean`, `dun`, `categoria`, `destino_previsto` (enum), `ultima_movimentacao` (timestamp; atualizado por trigger existente).
- Novo enum `avaria_destino`: `devolver_fornecedor`, `descartar`, `transferir_loja`, `aproveitamento_interno`, `aguardando_definicao`.
- Ajustar enum `avaria_status` para o fluxo operacional: `em_analise`, `aguardando_decisao`, `aguardando_devolucao`, `aguardando_coleta`, `finalizado`. Migrar valores atuais (`aguardando_analise` → `em_analise`, `separado`/`devolvido`/`descartado` → `finalizado` com destino apropriado; comentário de migração explica).
- Trigger existente `registrar_historico_avaria` estendido para capturar `destino_previsto`, `sku`, `ean` e atualizar `ultima_movimentacao` em qualquer UPDATE.
- Regra: um único registro para todo o ciclo (sem duplicar por status).

**Serviço `avarias.service.ts`**:

- Atualizar tipos `AvariaStatus`, `AvariaDestino`, `STATUS_LABEL`, `DESTINO_LABEL`.
- `criarComProduto({ produtoId?, quantidades, origem, destino, motivo, observacoes })` — snapshot dos campos do catálogo no momento do registro; se `produtoId` nulo, aceita cadastro manual só na ocorrência.
- `buscarProdutoParaBipagem(termo)` — delega a `catalogo/produtos.service.buscar`.
- Helper `diasEmAberto(avaria)` e `diasUltimaMovimentacao(avaria)`.

**Rotas**:

- `avarias.nova.tsx`: substituir campos livres de produto por **campo de bipagem** (input com foco automático, aceita EAN/DUN/SKU/descrição). Ao encontrar → preenche `produto`, `sku`, `ean`, `categoria`, `fornecedor` (via conciliação) automaticamente. Botão "Cadastrar manualmente" quando não achado. Adicionar select **Destino previsto**.
- `avarias.index.tsx`: 
  - Dashboard: 4 cards operacionais — "Em aberto", "Aguardando devolução", "Aguardando coleta/descarte", "Finalizadas no mês".
  - Painel **Necessitam atenção**: top 8 mais antigas (por dias em aberto).
  - Tabela: colunas Produto, SKU, Fornecedor, Qtd, Destino, Status, Dias em aberto, Última movimentação.
  - Filtros expandidos: produto, SKU, EAN, DUN, fornecedor, categoria, status, destino, motivo, período — todos com `normalizeSearch` (unaccent + lower).
- `avarias.$id.tsx`: exibir destino previsto editável, dias em aberto e última movimentação; manter fotos/histórico.

### 3. Arquitetura e integrações

- Nenhum módulo consulta `notas_fiscais` ou origens externas para produtos — só o Catálogo.
- Serviços organizados: `src/services/catalogo/` (novo), `src/services/avarias.service.ts` (refatorado).
- Auditoria continua via trigger existente + tabela `avaria_historico`.
- Preparado para ERP: `FonteSync` é uma interface; basta adicionar novo adaptador.

## Ordem de implementação

1. Migration 1: catálogo (`produtos_catalogo`, `produto_codigos`, `produto_origens_sync`, `fornecedores_conciliacao`) + índices + RLS + GRANTs.
2. Migration 2: alter `avarias` (novas colunas + enum destino + fluxo de status + trigger estendido).
3. Serviços: `catalogo/*`, refactor `avarias.service.ts`.
4. Rotas: `catalogo.*` (3 arquivos), refactor `avarias.nova.tsx`, `avarias.index.tsx`, `avarias.$id.tsx`.
5. Sidebar: adicionar "Catálogo de Produtos".
6. Validação: `tsgo`, preview visual das telas de bipagem e listagem.

## Fora do escopo (agora)

- Importadores reais de Excel/CSV/API/ERP — apenas interface + stub. Fonte inicial é a base atual de produtos já existente na aplicação.
- Redesign visual: manter `StatCard`, tokens, tipografia e componentes atuais.

## Perguntas antes de executar

1. **Base atual de produtos**: hoje não existe uma tabela dedicada de produtos — os produtos aparecem apenas dentro de `notas_fiscais` / itens de nota. Você quer que a sincronização inicial faça um *seed* do catálogo a partir dos produtos já mencionados nas notas fiscais existentes, ou o catálogo começa vazio e é preenchido manualmente / por importação futura?
2. **Migração dos status existentes** em `avarias`: posso mapear `aguardando_analise→em_analise`, `separado→aguardando_decisao`, `aguardando_devolucao→aguardando_devolucao`, `devolvido/descartado→finalizado` (preservando o destino via novo campo)? Ou prefere descartar/zerar os registros de teste atuais?
