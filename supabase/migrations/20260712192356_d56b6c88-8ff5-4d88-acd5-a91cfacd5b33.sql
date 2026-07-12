DROP TRIGGER IF EXISTS avarias_historico ON public.avarias;

CREATE TRIGGER avarias_historico_before_update
BEFORE UPDATE ON public.avarias
FOR EACH ROW EXECUTE FUNCTION public.registrar_historico_avaria();

CREATE TRIGGER avarias_historico_after_insert
AFTER INSERT ON public.avarias
FOR EACH ROW EXECUTE FUNCTION public.registrar_historico_avaria();