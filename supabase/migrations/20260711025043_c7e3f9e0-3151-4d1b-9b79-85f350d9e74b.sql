
-- ==========================================================
-- 1. CATÁLOGO DE PRODUTOS
-- ==========================================================

CREATE TABLE public.produtos_catalogo (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  criado_por UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  sku TEXT,
  descricao TEXT NOT NULL,
  ean TEXT,
  dun TEXT,
  categoria TEXT,
  unidade TEXT,
  codigo_fornecedor_origem TEXT,
  nome_fornecedor_origem TEXT,
  fornecedor_id UUID REFERENCES public.fornecedores(id) ON DELETE SET NULL,
  ativo BOOLEAN NOT NULL DEFAULT true,
  atributos JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.produtos_catalogo TO authenticated;
GRANT ALL ON public.produtos_catalogo TO service_role;

ALTER TABLE public.produtos_catalogo ENABLE ROW LEVEL SECURITY;

CREATE POLICY "produtos_select_own" ON public.produtos_catalogo
  FOR SELECT TO authenticated USING (criado_por = auth.uid());
CREATE POLICY "produtos_insert_own" ON public.produtos_catalogo
  FOR INSERT TO authenticated WITH CHECK (criado_por = auth.uid());
CREATE POLICY "produtos_update_own" ON public.produtos_catalogo
  FOR UPDATE TO authenticated USING (criado_por = auth.uid()) WITH CHECK (criado_por = auth.uid());
CREATE POLICY "produtos_delete_own" ON public.produtos_catalogo
  FOR DELETE TO authenticated USING (criado_por = auth.uid());

CREATE INDEX idx_produtos_criado_por ON public.produtos_catalogo(criado_por);
CREATE INDEX idx_produtos_sku ON public.produtos_catalogo(criado_por, lower(sku));
CREATE INDEX idx_produtos_ean ON public.produtos_catalogo(criado_por, ean);
CREATE INDEX idx_produtos_dun ON public.produtos_catalogo(criado_por, dun);
CREATE INDEX idx_produtos_descricao ON public.produtos_catalogo(criado_por, lower(descricao));
CREATE INDEX idx_produtos_ativo ON public.produtos_catalogo(criado_por, ativo);

CREATE TRIGGER trg_produtos_catalogo_updated_at
  BEFORE UPDATE ON public.produtos_catalogo
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Códigos adicionais (múltiplos EAN/DUN por produto)
CREATE TABLE public.produto_codigos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  produto_id UUID NOT NULL REFERENCES public.produtos_catalogo(id) ON DELETE CASCADE,
  criado_por UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL,
  codigo TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (produto_id, tipo, codigo)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.produto_codigos TO authenticated;
GRANT ALL ON public.produto_codigos TO service_role;

ALTER TABLE public.produto_codigos ENABLE ROW LEVEL SECURITY;

CREATE POLICY "produto_codigos_all_own" ON public.produto_codigos
  FOR ALL TO authenticated
  USING (criado_por = auth.uid())
  WITH CHECK (criado_por = auth.uid());

CREATE INDEX idx_produto_codigos_codigo ON public.produto_codigos(criado_por, codigo);
CREATE INDEX idx_produto_codigos_produto ON public.produto_codigos(produto_id);

-- Histórico/lotes de sincronização
CREATE TABLE public.produto_origens_sync (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  criado_por UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL,
  descricao TEXT,
  total_registros INT NOT NULL DEFAULT 0,
  total_novos INT NOT NULL DEFAULT 0,
  total_atualizados INT NOT NULL DEFAULT 0,
  executado_em TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.produto_origens_sync TO authenticated;
GRANT ALL ON public.produto_origens_sync TO service_role;

ALTER TABLE public.produto_origens_sync ENABLE ROW LEVEL SECURITY;

CREATE POLICY "sync_all_own" ON public.produto_origens_sync
  FOR ALL TO authenticated
  USING (criado_por = auth.uid())
  WITH CHECK (criado_por = auth.uid());

-- Conciliação de fornecedores (nome/código origem → fornecedor oficial)
CREATE TABLE public.fornecedores_conciliacao (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  criado_por UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  nome_origem TEXT,
  codigo_origem TEXT,
  fornecedor_id UUID NOT NULL REFERENCES public.fornecedores(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.fornecedores_conciliacao TO authenticated;
GRANT ALL ON public.fornecedores_conciliacao TO service_role;

ALTER TABLE public.fornecedores_conciliacao ENABLE ROW LEVEL SECURITY;

CREATE POLICY "concil_all_own" ON public.fornecedores_conciliacao
  FOR ALL TO authenticated
  USING (criado_por = auth.uid())
  WITH CHECK (criado_por = auth.uid());

CREATE INDEX idx_concil_nome ON public.fornecedores_conciliacao(criado_por, lower(nome_origem));
CREATE INDEX idx_concil_codigo ON public.fornecedores_conciliacao(criado_por, codigo_origem);

CREATE TRIGGER trg_concil_updated_at
  BEFORE UPDATE ON public.fornecedores_conciliacao
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ==========================================================
-- 2. REFATORAÇÃO DE AVARIAS
-- ==========================================================

-- 2.1 Novo enum de destino
CREATE TYPE public.avaria_destino AS ENUM (
  'aguardando_definicao',
  'devolver_fornecedor',
  'descartar',
  'transferir_loja',
  'aproveitamento_interno'
);

-- 2.2 Novas colunas
ALTER TABLE public.avarias
  ADD COLUMN produto_id UUID REFERENCES public.produtos_catalogo(id) ON DELETE SET NULL,
  ADD COLUMN sku TEXT,
  ADD COLUMN ean TEXT,
  ADD COLUMN dun TEXT,
  ADD COLUMN categoria TEXT,
  ADD COLUMN destino_previsto public.avaria_destino NOT NULL DEFAULT 'aguardando_definicao',
  ADD COLUMN ultima_movimentacao TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE INDEX idx_avarias_produto ON public.avarias(produto_id);
CREATE INDEX idx_avarias_destino ON public.avarias(destino_previsto);
CREATE INDEX idx_avarias_sku ON public.avarias(criado_por, lower(sku));

-- 2.3 Mapeamento de status antigos → novos
-- old: aguardando_analise, separado, aguardando_devolucao, devolvido, descartado, finalizado
-- new: em_analise, aguardando_decisao, aguardando_devolucao, aguardando_coleta, finalizado
ALTER TYPE public.avaria_status ADD VALUE IF NOT EXISTS 'em_analise';
ALTER TYPE public.avaria_status ADD VALUE IF NOT EXISTS 'aguardando_decisao';
ALTER TYPE public.avaria_status ADD VALUE IF NOT EXISTS 'aguardando_coleta';

-- Migrações são realizadas em duas etapas (o novo enum value precisa estar commitado
-- antes de ser usado em UPDATEs). A parte de UPDATE ficará em uma migration seguinte
-- assim que este commit for aceito; por ora, apenas garantimos que os valores existam.

-- 2.4 Extender trigger de histórico para novos campos + atualizar ultima_movimentacao
CREATE OR REPLACE FUNCTION public.registrar_historico_avaria()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  campos TEXT[] := ARRAY[
    'status','produto','fornecedor','origem',
    'quantidade_total','quantidade_aproveitavel','quantidade_descarte',
    'motivo','observacoes','responsavel','codigo',
    'destino_previsto','sku','ean','dun','categoria','produto_id'
  ];
  c TEXT; vo TEXT; vn TEXT;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    FOREACH c IN ARRAY campos LOOP
      EXECUTE format('SELECT ($1).%I::text, ($2).%I::text', c, c) INTO vo, vn USING OLD, NEW;
      IF vo IS DISTINCT FROM vn THEN
        INSERT INTO public.avaria_historico (avaria_id, criado_por, acao, campo, valor_anterior, valor_novo)
        VALUES (NEW.id, COALESCE(auth.uid(), NEW.criado_por),
                CASE WHEN c='status' THEN 'status'
                     WHEN c='destino_previsto' THEN 'destino'
                     ELSE 'alteracao' END,
                c, vo, vn);
      END IF;
    END LOOP;
    NEW.ultima_movimentacao := now();
    IF NEW.status::text = 'finalizado' AND OLD.status IS DISTINCT FROM NEW.status AND NEW.finalizada_em IS NULL THEN
      NEW.finalizada_em := now();
    END IF;
  ELSIF TG_OP = 'INSERT' THEN
    INSERT INTO public.avaria_historico (avaria_id, criado_por, acao, campo, valor_anterior, valor_novo)
    VALUES (NEW.id, NEW.criado_por, 'criacao', NULL, NULL, NULL);
  END IF;
  RETURN NEW;
END $function$;

REVOKE EXECUTE ON FUNCTION public.registrar_historico_avaria() FROM PUBLIC, anon, authenticated;
