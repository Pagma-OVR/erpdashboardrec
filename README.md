# ERP RECEBIMENTO

Crie um sistema web moderno, responsivo e intuitivo para gerenciamento de notas fiscais digitalizadas de devolução.

Objetivo

O sistema deve permitir armazenar, organizar e consultar notas fiscais digitalizadas, facilitando a localização dos documentos e o controle das devoluções realizadas.

Funcionalidades

Dashboard

 Total de notas cadastradas.

 Total de fornecedores.

 Quantidade de devoluções por mês.

 Gráfico de devoluções por fornecedor.

 Últimas notas cadastradas.

Cadastro de Nota Fiscal

Criar um formulário contendo os seguintes campos:

 Nome do fornecedor (obrigatório)

 Número da nota fiscal (opcional)

 Data de emissão da nota (obrigatório)

 Motivo da devolução (obrigatório)

 Observações (opcional)

 Upload do arquivo da nota fiscal (PDF, JPG ou PNG)

 Data de cadastro (automática)

Listagem

Exibir uma tabela contendo:

 Nome do fornecedor

 Data de emissão

 Motivo da devolução

 Nome do arquivo

 Data de cadastro

 Ações:

 Visualizar

 Editar

 Excluir

 Baixar arquivo

Pesquisa e Filtros

Permitir pesquisa por:

 Nome do fornecedor

 Data de emissão

 Período

 Motivo da devolução

 Número da nota fiscal

Visualização

Ao abrir um registro, mostrar:

 Todos os dados cadastrados.

 Pré-visualização do PDF ou da imagem da nota fiscal.

 Botão para download.

Organização

Os arquivos devem ficar vinculados ao registro correspondente, permitindo acesso rápido ao documento.

Banco de Dados

Criar uma tabela chamada notas_fiscais com os seguintes campos:

 id

 fornecedor

 numero_nota

 data_emissao

 motivo_devolucao

 observacoes

 arquivo_url

 nome_arquivo

 data_cadastro

 criado_por

Interface

Utilizar um layout limpo e profissional com:

 Sidebar de navegação.

 Dashboard inicial.

 Tema claro.

 Componentes modernos.

 Design responsivo para desktop, tablet e celular.

Tecnologias

Desenvolver utilizando:

 React

 TypeScript

 Tailwind CSS

 Supabase (Autenticação, Banco de Dados e Storage)

 Upload de arquivos para o Storage do Supabase.

Autenticação

Implementar login por e-mail e senha utilizando Supabase Auth.

Após o login, o usuário deve acessar apenas o sistema autenticado.

Permissões

Cada usuário deve visualizar apenas as notas fiscais cadastradas por ele, utilizando Row Level Security (RLS) do Supabase.

Recursos Extras

 Paginação na listagem.

 Ordenação por data de emissão.

 Exportação da lista para Excel (.xlsx).

 Exportação para PDF.

 Notificações de sucesso e erro (toast).

 Confirmação antes de excluir registros.

 Validação de todos os campos obrigatórios.

 Indicador de upload durante o envio do arquivo.

 Limite de upload de 20 MB por arquivo.

 Aceitar apenas arquivos PDF, JPG, JPEG e PNG.

Estrutura do Projeto

Organizar o código em componentes reutilizáveis:

 Dashboard

 Cadastro de Nota Fiscal

 Listagem

 Visualização

 Login

 Componentes de formulário

 Componentes de tabela

 Componentes de upload

Utilizar boas práticas de desenvolvimento, código limpo, componentes reutilizáveis e interface elegante com foco em produtividade e facilidade de uso. O sistema deve estar pronto para publicação após a configuração das credenciais do Supabase.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://erpdashboardrec.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/edc9684f-fa72-45a7-a20f-8bf96a3660ba).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
