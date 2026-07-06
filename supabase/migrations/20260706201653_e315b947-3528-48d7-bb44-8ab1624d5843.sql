
CREATE TABLE public.canhotos_retidos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  criado_por uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  fornecedor text NOT NULL,
  numero_nota text,
  data_retencao date NOT NULL DEFAULT CURRENT_DATE,
  devolucao_pendente boolean NOT NULL DEFAULT false,
  pagamento_pendente boolean NOT NULL DEFAULT false,
  valor numeric(12,2),
  observacoes text,
  status text NOT NULL DEFAULT 'pendente',
  resolvido_em timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.canhotos_retidos TO authenticated;
GRANT ALL ON public.canhotos_retidos TO service_role;

ALTER TABLE public.canhotos_retidos ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Owner can view canhotos" ON public.canhotos_retidos
  FOR SELECT TO authenticated USING (auth.uid() = criado_por);
CREATE POLICY "Owner can insert canhotos" ON public.canhotos_retidos
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = criado_por);
CREATE POLICY "Owner can update canhotos" ON public.canhotos_retidos
  FOR UPDATE TO authenticated USING (auth.uid() = criado_por) WITH CHECK (auth.uid() = criado_por);
CREATE POLICY "Owner can delete canhotos" ON public.canhotos_retidos
  FOR DELETE TO authenticated USING (auth.uid() = criado_por);

CREATE TRIGGER update_canhotos_retidos_updated_at
  BEFORE UPDATE ON public.canhotos_retidos
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

CREATE INDEX idx_canhotos_criado_por ON public.canhotos_retidos(criado_por);
CREATE INDEX idx_canhotos_status ON public.canhotos_retidos(status);
