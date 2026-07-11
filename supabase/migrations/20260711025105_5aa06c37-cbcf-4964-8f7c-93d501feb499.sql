
-- Migra status antigos → novos
UPDATE public.avarias SET status = 'em_analise'::avaria_status WHERE status::text = 'aguardando_analise';
UPDATE public.avarias SET status = 'aguardando_decisao'::avaria_status WHERE status::text = 'separado';
UPDATE public.avarias
  SET status = 'finalizado'::avaria_status,
      destino_previsto = 'devolver_fornecedor'::avaria_destino
  WHERE status::text = 'devolvido';
UPDATE public.avarias
  SET status = 'finalizado'::avaria_status,
      destino_previsto = 'descartar'::avaria_destino
  WHERE status::text = 'descartado';

-- Reforça revoke de EXECUTE em todas as SECURITY DEFINER internas de sistema
REVOKE EXECUTE ON FUNCTION public.registrar_historico_avaria() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.registrar_historico_nota() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.vincular_fornecedor() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.update_updated_at_column() FROM PUBLIC, anon, authenticated;
