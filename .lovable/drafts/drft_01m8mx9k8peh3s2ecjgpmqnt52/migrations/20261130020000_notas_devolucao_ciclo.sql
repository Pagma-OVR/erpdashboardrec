-- Ciclo de vida das notas de devolução (aditivo)
ALTER TABLE public.notas_fiscais
  ADD COLUMN IF NOT EXISTS status_devolucao text NOT NULL DEFAULT 'emitida',
  ADD COLUMN IF NOT EXISTS tipo_devolucao text,
  ADD COLUMN IF NOT EXISTS motivo_codigo text,
  ADD COLUMN IF NOT EXISTS emitida_em timestamptz,
  ADD COLUMN IF NOT EXISTS enviada_em timestamptz,
  ADD COLUMN IF NOT EXISTS creditada_em timestamptz,
  ADD COLUMN IF NOT EXISTS concluida_em timestamptz,
  ADD COLUMN IF NOT EXISTS cancelada_em timestamptz;

UPDATE public.notas_fiscais SET emitida_em = COALESCE(emitida_em, data_cadastro) WHERE emitida_em IS NULL;

CREATE OR REPLACE FUNCTION public.validar_status_devolucao()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.status_devolucao NOT IN ('rascunho','emitida','enviada','creditada','concluida','cancelada') THEN
    RAISE EXCEPTION 'Status de devolução inválido: %', NEW.status_devolucao;
  END IF;
  IF NEW.tipo_devolucao IS NOT NULL AND NEW.tipo_devolucao NOT IN ('total','parcial') THEN
    RAISE EXCEPTION 'Tipo de devolução inválido: %', NEW.tipo_devolucao;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_validar_status_devolucao ON public.notas_fiscais;
CREATE TRIGGER trg_validar_status_devolucao BEFORE INSERT OR UPDATE ON public.notas_fiscais
  FOR EACH ROW EXECUTE FUNCTION public.validar_status_devolucao();

CREATE INDEX IF NOT EXISTS idx_notas_fiscais_status_devolucao ON public.notas_fiscais (status_devolucao);
