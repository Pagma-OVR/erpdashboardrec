
CREATE TABLE public.notas_fiscais (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  criado_por UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  fornecedor TEXT NOT NULL,
  numero_nota TEXT,
  data_emissao DATE NOT NULL,
  motivo_devolucao TEXT NOT NULL,
  observacoes TEXT,
  arquivo_url TEXT,
  nome_arquivo TEXT,
  data_cadastro TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.notas_fiscais TO authenticated;
GRANT ALL ON public.notas_fiscais TO service_role;

ALTER TABLE public.notas_fiscais ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users select own notas" ON public.notas_fiscais
  FOR SELECT TO authenticated USING (auth.uid() = criado_por);
CREATE POLICY "Users insert own notas" ON public.notas_fiscais
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = criado_por);
CREATE POLICY "Users update own notas" ON public.notas_fiscais
  FOR UPDATE TO authenticated USING (auth.uid() = criado_por) WITH CHECK (auth.uid() = criado_por);
CREATE POLICY "Users delete own notas" ON public.notas_fiscais
  FOR DELETE TO authenticated USING (auth.uid() = criado_por);

CREATE INDEX idx_notas_fiscais_criado_por ON public.notas_fiscais(criado_por);
CREATE INDEX idx_notas_fiscais_data_emissao ON public.notas_fiscais(data_emissao DESC);
CREATE INDEX idx_notas_fiscais_fornecedor ON public.notas_fiscais(fornecedor);

CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

CREATE TRIGGER update_notas_fiscais_updated_at
  BEFORE UPDATE ON public.notas_fiscais
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
