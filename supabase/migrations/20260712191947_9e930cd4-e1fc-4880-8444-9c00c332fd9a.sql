-- Converte as funções de trigger para SECURITY INVOKER.
-- Elas apenas gravam histórico/atualizam timestamps e/ou inserem em tabelas
-- protegidas por RLS scoped a auth.uid(), então executar no contexto do
-- usuário autenticado é seguro e resolve o warning do linter.
ALTER FUNCTION public.registrar_historico_avaria() SECURITY INVOKER;
ALTER FUNCTION public.registrar_historico_nota() SECURITY INVOKER;
ALTER FUNCTION public.vincular_fornecedor() SECURITY INVOKER;
ALTER FUNCTION public.update_updated_at_column() SECURITY INVOKER;