ALTER TABLE public.notas_pendencias
  ADD COLUMN IF NOT EXISTS status_origem text;

CREATE INDEX IF NOT EXISTS idx_notas_pendencias_status_origem
  ON public.notas_pendencias (status_origem);