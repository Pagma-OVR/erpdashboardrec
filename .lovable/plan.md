## Objetivo
Transformar o sistema atual (cadastro simples de notas de devolução) em uma aplicação corporativa estilo ERP para as áreas de Recebimento, Qualidade e Fiscal, mantendo a identidade azul, limpa e profissional.

## 1. Banco de Dados (migração única)
Expandir `notas_fiscais` com novos campos:
- `serie`, `valor_nota` (numeric), `empresa`, `filial`, `pedido`, `transportadora`
- `categoria_devolucao`, `responsavel`, `prioridade` (baixa/media/alta/urgente), `prazo` (date)
- `status` (enum: cadastrada, em_conferencia, em_analise, enviada_fornecedor, aguardando_retorno, finalizada, cancelada) — default `cadastrada`
- `finalizada_em` (para cálculo de prazo médio)

Novas tabelas (todas com RLS por `criado_por` / `user_id`, GRANTs para authenticated + service_role):
- `fornecedores` (nome, cnpj, contato, email, telefone, ativo)
- `nota_historico` (nota_id, user_id, acao, campo, valor_anterior, valor_novo, created_at) — trigger que registra alterações
- `nota_comentarios` (nota_id, user_id, texto, created_at)
- `nota_anexos` (nota_id, user_id, nome, path, tipo, tamanho, created_at) — múltiplos arquivos além do principal

## 2. Layout / Navegação
Substituir topbar simples por **sidebar corporativa** (shadcn Sidebar) com módulos:
- Dashboard, Notas Fiscais, Fornecedores, Relatórios, Usuários, Configurações
- Rodapé da sidebar com usuário logado e logout
- Header com breadcrumb + busca global + botão "Nova Nota"

## 3. Dashboard reformulado
KPIs operacionais em cards: Total de Notas, Em Análise, Finalizadas, Valor Total Devolvido, Prazo Médio de Resolução (dias), Fornecedores Ativos.
Gráficos (recharts):
- Evolução mensal (linha/área) — 12 meses
- Distribuição por status (pizza/donut)
- Top motivos de devolução (barra horizontal)
- Valor devolvido por período (barra)
- Ranking de fornecedores (barra horizontal top 10)

## 4. Listagem de Notas
- Filtros avançados colapsáveis: Fornecedor, NF, Status (multi), Motivo, Responsável, faixa de Valor, período de emissão
- Badges coloridos por status e prioridade
- Ordenação clicável em todas colunas
- Ações rápidas por linha (dropdown): Visualizar, Editar, Download, Duplicar, Excluir
- Paginação moderna (10/25/50/100 por página) com contador
- Exportar Excel/PDF respeitando filtros

## 5. Detalhes da Nota (`/notas/$id`)
Layout em abas ou seções:
- Cabeçalho com status, prioridade, ações
- Visualizador de arquivo (PDF/imagem)
- Dados da Nota + Dados da Devolução
- Histórico de alterações (timeline)
- Comentários (thread)
- Anexos múltiplos (upload/download)

## 6. Cadastro/Edição
Formulário em seções (Accordion ou Tabs):
- **Dados da Nota**: Empresa, Filial, Fornecedor, Nº NF, Série, Data emissão, Valor, Pedido, Transportadora
- **Dados da Devolução**: Motivo, Categoria, Status, Responsável, Prioridade, Prazo
- **Observações**: campo longo
- **Anexos**: arquivo principal + múltiplos anexos

## 7. Módulos novos
- **Fornecedores**: CRUD com listagem, busca, status ativo
- **Relatórios**: filtros por período/status/fornecedor + export
- **Usuários**: listagem simples (perfil do usuário atual + convites básicos — placeholder honesto se fora de escopo)
- **Configurações**: preferências de exibição, motivos e categorias customizáveis

## 8. Design System
Manter paleta azul corporativa; refinar tokens em `styles.css`:
- Cor primária azul (#1E40AF/blue-800) + azul claro para acentos
- Cards com sombra suave, radius consistente
- Badges semânticos por status (cinza, amarelo, azul, roxo, laranja, verde, vermelho)
- Densidade compacta estilo ERP

## Detalhes Técnicos
- Todas as queries via TanStack Query com invalidação
- Trigger SQL `AFTER UPDATE` em `notas_fiscais` inserindo em `nota_historico`
- Helpers em `src/lib/notas.ts` para status/prioridade (labels, cores, ícones)
- Componentes reutilizáveis: `StatusBadge`, `PrioridadeBadge`, `DataTable`, `FiltersPanel`, `KPICard`

## Escopo desta entrega
Aplicação completa dos itens 1–8. Módulo Usuários entregue como visualização do perfil próprio + lista de usuários da tabela auth (via server fn com admin) — sem convites por email nesta rodada. Configurações entregues como listas editáveis de Motivos/Categorias armazenadas em tabela `configuracoes` simples.
