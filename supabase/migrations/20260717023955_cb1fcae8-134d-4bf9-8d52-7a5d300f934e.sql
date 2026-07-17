ALTER TABLE public.avarias ADD COLUMN lote_id uuid;
CREATE INDEX IF NOT EXISTS idx_avarias_lote_id ON public.avarias(lote_id);