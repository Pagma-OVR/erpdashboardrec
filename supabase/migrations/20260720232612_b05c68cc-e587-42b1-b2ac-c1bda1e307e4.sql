
CREATE TYPE public.nota_pendencia_status AS ENUM ('pendente','resolvida','justificada');

CREATE TABLE public.notas_pendencias (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  criado_por UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  numero_nota TEXT NOT NULL,
  serie TEXT,
  fornecedor TEXT NOT NULL,
  cnpj_fornecedor TEXT,
  valor_nota NUMERIC(14,2),
  data_emissao DATE,
  dados_extras JSONB NOT NULL DEFAULT '{}'::jsonb,
  status public.nota_pendencia_status NOT NULL DEFAULT 'pendente',
  motivo_justificativa TEXT,
  resolvida_em TIMESTAMPTZ,
  resolvida_nota_id UUID REFERENCES public.notas_fiscais(id) ON DELETE SET NULL,
  chave_dedup TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (criado_por, chave_dedup)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.notas_pendencias TO authenticated;
GRANT ALL ON public.notas_pendencias TO service_role;

ALTER TABLE public.notas_pendencias ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own pendencias" ON public.notas_pendencias
  FOR ALL USING (auth.uid() = criado_por) WITH CHECK (auth.uid() = criado_por);

CREATE INDEX idx_notas_pendencias_criado_por ON public.notas_pendencias(criado_por);
CREATE INDEX idx_notas_pendencias_status ON public.notas_pendencias(status);

CREATE TRIGGER update_notas_pendencias_updated_at
  BEFORE UPDATE ON public.notas_pendencias
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
