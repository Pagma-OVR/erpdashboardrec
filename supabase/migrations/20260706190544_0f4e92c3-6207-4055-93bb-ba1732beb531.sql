
-- ============== ENUMS ==============
DO $$ BEGIN
  CREATE TYPE public.nota_status AS ENUM (
    'cadastrada','em_conferencia','em_analise','enviada_fornecedor',
    'aguardando_retorno','finalizada','cancelada'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.nota_prioridade AS ENUM ('baixa','media','alta','urgente');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- ============== NOTAS_FISCAIS: novos campos ==============
ALTER TABLE public.notas_fiscais
  ADD COLUMN IF NOT EXISTS serie TEXT,
  ADD COLUMN IF NOT EXISTS valor_nota NUMERIC(14,2),
  ADD COLUMN IF NOT EXISTS empresa TEXT,
  ADD COLUMN IF NOT EXISTS filial TEXT,
  ADD COLUMN IF NOT EXISTS pedido TEXT,
  ADD COLUMN IF NOT EXISTS transportadora TEXT,
  ADD COLUMN IF NOT EXISTS categoria_devolucao TEXT,
  ADD COLUMN IF NOT EXISTS responsavel TEXT,
  ADD COLUMN IF NOT EXISTS prioridade public.nota_prioridade NOT NULL DEFAULT 'media',
  ADD COLUMN IF NOT EXISTS prazo DATE,
  ADD COLUMN IF NOT EXISTS status public.nota_status NOT NULL DEFAULT 'cadastrada',
  ADD COLUMN IF NOT EXISTS finalizada_em TIMESTAMPTZ;

-- ============== FORNECEDORES ==============
CREATE TABLE IF NOT EXISTS public.fornecedores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  criado_por UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  cnpj TEXT,
  contato TEXT,
  email TEXT,
  telefone TEXT,
  ativo BOOLEAN NOT NULL DEFAULT true,
  observacoes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.fornecedores TO authenticated;
GRANT ALL ON public.fornecedores TO service_role;
ALTER TABLE public.fornecedores ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own_fornecedores_select" ON public.fornecedores FOR SELECT TO authenticated USING (auth.uid() = criado_por);
CREATE POLICY "own_fornecedores_insert" ON public.fornecedores FOR INSERT TO authenticated WITH CHECK (auth.uid() = criado_por);
CREATE POLICY "own_fornecedores_update" ON public.fornecedores FOR UPDATE TO authenticated USING (auth.uid() = criado_por) WITH CHECK (auth.uid() = criado_por);
CREATE POLICY "own_fornecedores_delete" ON public.fornecedores FOR DELETE TO authenticated USING (auth.uid() = criado_por);
CREATE TRIGGER trg_fornecedores_updated BEFORE UPDATE ON public.fornecedores FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ============== NOTA_HISTORICO ==============
CREATE TABLE IF NOT EXISTS public.nota_historico (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nota_id UUID NOT NULL REFERENCES public.notas_fiscais(id) ON DELETE CASCADE,
  criado_por UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  acao TEXT NOT NULL,
  campo TEXT,
  valor_anterior TEXT,
  valor_novo TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.nota_historico TO authenticated;
GRANT ALL ON public.nota_historico TO service_role;
ALTER TABLE public.nota_historico ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own_historico_select" ON public.nota_historico FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.notas_fiscais n WHERE n.id = nota_id AND n.criado_por = auth.uid()));
CREATE POLICY "own_historico_insert" ON public.nota_historico FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = criado_por AND EXISTS (SELECT 1 FROM public.notas_fiscais n WHERE n.id = nota_id AND n.criado_por = auth.uid()));

-- ============== NOTA_COMENTARIOS ==============
CREATE TABLE IF NOT EXISTS public.nota_comentarios (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nota_id UUID NOT NULL REFERENCES public.notas_fiscais(id) ON DELETE CASCADE,
  criado_por UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  texto TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.nota_comentarios TO authenticated;
GRANT ALL ON public.nota_comentarios TO service_role;
ALTER TABLE public.nota_comentarios ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own_com_select" ON public.nota_comentarios FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.notas_fiscais n WHERE n.id = nota_id AND n.criado_por = auth.uid()));
CREATE POLICY "own_com_insert" ON public.nota_comentarios FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = criado_por AND EXISTS (SELECT 1 FROM public.notas_fiscais n WHERE n.id = nota_id AND n.criado_por = auth.uid()));
CREATE POLICY "own_com_update" ON public.nota_comentarios FOR UPDATE TO authenticated USING (auth.uid() = criado_por) WITH CHECK (auth.uid() = criado_por);
CREATE POLICY "own_com_delete" ON public.nota_comentarios FOR DELETE TO authenticated USING (auth.uid() = criado_por);

-- ============== NOTA_ANEXOS ==============
CREATE TABLE IF NOT EXISTS public.nota_anexos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nota_id UUID NOT NULL REFERENCES public.notas_fiscais(id) ON DELETE CASCADE,
  criado_por UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  nome TEXT NOT NULL,
  path TEXT NOT NULL,
  tipo TEXT,
  tamanho BIGINT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, DELETE ON public.nota_anexos TO authenticated;
GRANT ALL ON public.nota_anexos TO service_role;
ALTER TABLE public.nota_anexos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own_anexo_select" ON public.nota_anexos FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.notas_fiscais n WHERE n.id = nota_id AND n.criado_por = auth.uid()));
CREATE POLICY "own_anexo_insert" ON public.nota_anexos FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = criado_por AND EXISTS (SELECT 1 FROM public.notas_fiscais n WHERE n.id = nota_id AND n.criado_por = auth.uid()));
CREATE POLICY "own_anexo_delete" ON public.nota_anexos FOR DELETE TO authenticated USING (auth.uid() = criado_por);

-- ============== CONFIGURACOES_LISTA ==============
CREATE TABLE IF NOT EXISTS public.configuracoes_lista (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  criado_por UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL, -- 'motivo' | 'categoria'
  valor TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (criado_por, tipo, valor)
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.configuracoes_lista TO authenticated;
GRANT ALL ON public.configuracoes_lista TO service_role;
ALTER TABLE public.configuracoes_lista ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own_cfg_all" ON public.configuracoes_lista FOR ALL TO authenticated USING (auth.uid() = criado_por) WITH CHECK (auth.uid() = criado_por);

-- ============== TRIGGER DE HISTÓRICO ==============
CREATE OR REPLACE FUNCTION public.registrar_historico_nota()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  campos TEXT[] := ARRAY['status','prioridade','responsavel','motivo_devolucao','categoria_devolucao','valor_nota','prazo','fornecedor'];
  c TEXT;
  vo TEXT;
  vn TEXT;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    FOREACH c IN ARRAY campos LOOP
      EXECUTE format('SELECT ($1).%I::text, ($2).%I::text', c, c) INTO vo, vn USING OLD, NEW;
      IF vo IS DISTINCT FROM vn THEN
        INSERT INTO public.nota_historico (nota_id, criado_por, acao, campo, valor_anterior, valor_novo)
        VALUES (NEW.id, COALESCE(auth.uid(), NEW.criado_por), 'alteracao', c, vo, vn);
      END IF;
    END LOOP;
    IF NEW.status = 'finalizada' AND (OLD.status IS DISTINCT FROM NEW.status) AND NEW.finalizada_em IS NULL THEN
      NEW.finalizada_em := now();
    END IF;
  ELSIF TG_OP = 'INSERT' THEN
    INSERT INTO public.nota_historico (nota_id, criado_por, acao, campo, valor_anterior, valor_novo)
    VALUES (NEW.id, NEW.criado_por, 'criacao', NULL, NULL, NULL);
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_notas_historico_upd ON public.notas_fiscais;
CREATE TRIGGER trg_notas_historico_upd
BEFORE UPDATE ON public.notas_fiscais
FOR EACH ROW EXECUTE FUNCTION public.registrar_historico_nota();

DROP TRIGGER IF EXISTS trg_notas_historico_ins ON public.notas_fiscais;
CREATE TRIGGER trg_notas_historico_ins
AFTER INSERT ON public.notas_fiscais
FOR EACH ROW EXECUTE FUNCTION public.registrar_historico_nota();

CREATE INDEX IF NOT EXISTS idx_notas_status ON public.notas_fiscais(status);
CREATE INDEX IF NOT EXISTS idx_notas_criado_por ON public.notas_fiscais(criado_por);
CREATE INDEX IF NOT EXISTS idx_hist_nota ON public.nota_historico(nota_id);
CREATE INDEX IF NOT EXISTS idx_com_nota ON public.nota_comentarios(nota_id);
CREATE INDEX IF NOT EXISTS idx_anx_nota ON public.nota_anexos(nota_id);
