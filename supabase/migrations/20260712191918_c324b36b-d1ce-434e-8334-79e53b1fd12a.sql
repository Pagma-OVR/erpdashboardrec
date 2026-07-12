-- Restaura EXECUTE nas funções usadas exclusivamente como triggers.
-- O Postgres exige que o invocador do INSERT/UPDATE que dispara o trigger
-- tenha EXECUTE na função do trigger, mesmo quando ela é SECURITY DEFINER.
-- A ausência dessa permissão estava impedindo o registro de ocorrências.
GRANT EXECUTE ON FUNCTION public.registrar_historico_avaria() TO authenticated;
GRANT EXECUTE ON FUNCTION public.registrar_historico_nota() TO authenticated;
GRANT EXECUTE ON FUNCTION public.vincular_fornecedor() TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_updated_at_column() TO authenticated;