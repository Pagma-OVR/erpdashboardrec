
DO $$ BEGIN
  CREATE TYPE public.palete_status AS ENUM (
    'em_montagem','expedido','aguardando_devolucao_fornecedor','finalizado','cancelado'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE SEQUENCE IF NOT EXISTS public.palete_codigo_seq;

CREATE TABLE IF NOT EXISTS public.paletes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  criado_por uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  codigo text NOT NULL UNIQUE DEFAULT ('PAL-' || to_char(now(),'YYYY') || '-' || lpad(nextval('public.palete_codigo_seq')::text, 5, '0')),
  status public.palete_status NOT NULL DEFAULT 'em_montagem',
  responsavel text,
  loja_destino text,
  transportadora text,
  observacoes text,
  observacoes_finais text,
  notas_fiscais text[] NOT NULL DEFAULT '{}',
  data_expedicao timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.paletes TO authenticated;
GRANT ALL ON public.paletes TO service_role;
GRANT USAGE, SELECT, UPDATE ON SEQUENCE public.palete_codigo_seq TO authenticated;
GRANT ALL ON SEQUENCE public.palete_codigo_seq TO service_role;

ALTER TABLE public.paletes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "paletes_select_own" ON public.paletes
  FOR SELECT TO authenticated USING (auth.uid() = criado_por);
CREATE POLICY "paletes_insert_own" ON public.paletes
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = criado_por);
CREATE POLICY "paletes_update_own" ON public.paletes
  FOR UPDATE TO authenticated USING (auth.uid() = criado_por) WITH CHECK (auth.uid() = criado_por);
CREATE POLICY "paletes_delete_own" ON public.paletes
  FOR DELETE TO authenticated USING (auth.uid() = criado_por);

CREATE TRIGGER paletes_set_updated_at
  BEFORE UPDATE ON public.paletes
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE INDEX IF NOT EXISTS idx_paletes_criado_por ON public.paletes(criado_por);
CREATE INDEX IF NOT EXISTS idx_paletes_status ON public.paletes(status);
CREATE INDEX IF NOT EXISTS idx_avarias_lote_id ON public.avarias(lote_id);
