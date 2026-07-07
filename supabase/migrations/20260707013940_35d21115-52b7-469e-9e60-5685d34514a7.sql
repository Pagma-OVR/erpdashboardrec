
-- =========================================================
-- 1) EMPRESAS (multi-tenant scaffold)
-- =========================================================
CREATE TABLE IF NOT EXISTS public.empresas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nome text NOT NULL,
  cnpj text,
  criado_por uuid NOT NULL,
  ativo boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.empresas TO authenticated;
GRANT ALL ON public.empresas TO service_role;
ALTER TABLE public.empresas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "empresas_owner_all" ON public.empresas
  FOR ALL TO authenticated
  USING (auth.uid() = criado_por) WITH CHECK (auth.uid() = criado_por);
CREATE TRIGGER trg_empresas_updated BEFORE UPDATE ON public.empresas
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- =========================================================
-- 2) PROFILES
-- =========================================================
CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  nome text,
  avatar_url text,
  empresa_padrao_id uuid REFERENCES public.empresas(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "profiles_self_all" ON public.profiles
  FOR ALL TO authenticated
  USING (auth.uid() = id) WITH CHECK (auth.uid() = id);
CREATE TRIGGER trg_profiles_updated BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Auto-create profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, nome)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'nome', NEW.email))
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- Backfill profiles for existing users
INSERT INTO public.profiles (id)
SELECT id FROM auth.users
ON CONFLICT (id) DO NOTHING;

-- =========================================================
-- 3) ROLES
-- =========================================================
DO $$ BEGIN
  CREATE TYPE public.app_role AS ENUM ('admin', 'gestor', 'operador');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  empresa_id uuid REFERENCES public.empresas(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role, empresa_id)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "user_roles_self_read" ON public.user_roles
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role);
$$;

-- =========================================================
-- 4) FKs em fornecedores / notas_fiscais / canhotos_retidos
-- =========================================================
ALTER TABLE public.fornecedores ADD COLUMN IF NOT EXISTS empresa_id uuid REFERENCES public.empresas(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_fornecedores_empresa ON public.fornecedores(empresa_id);
CREATE INDEX IF NOT EXISTS idx_fornecedores_criado_por ON public.fornecedores(criado_por);
CREATE UNIQUE INDEX IF NOT EXISTS uq_fornecedores_criado_por_nome
  ON public.fornecedores(criado_por, lower(btrim(nome)));

ALTER TABLE public.notas_fiscais
  ADD COLUMN IF NOT EXISTS fornecedor_id uuid REFERENCES public.fornecedores(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS empresa_id uuid REFERENCES public.empresas(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_notas_fornecedor ON public.notas_fiscais(fornecedor_id);
CREATE INDEX IF NOT EXISTS idx_notas_empresa ON public.notas_fiscais(empresa_id);
CREATE INDEX IF NOT EXISTS idx_notas_criado_por ON public.notas_fiscais(criado_por);

ALTER TABLE public.canhotos_retidos
  ADD COLUMN IF NOT EXISTS fornecedor_id uuid REFERENCES public.fornecedores(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS empresa_id uuid REFERENCES public.empresas(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS idx_canhotos_fornecedor ON public.canhotos_retidos(fornecedor_id);
CREATE INDEX IF NOT EXISTS idx_canhotos_empresa ON public.canhotos_retidos(empresa_id);

-- =========================================================
-- 5) Trigger para criar/vincular fornecedor a partir do texto
-- =========================================================
CREATE OR REPLACE FUNCTION public.vincular_fornecedor()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_nome text;
  v_id uuid;
BEGIN
  IF NEW.fornecedor_id IS NOT NULL THEN
    RETURN NEW;
  END IF;
  v_nome := btrim(NEW.fornecedor);
  IF v_nome IS NULL OR v_nome = '' THEN
    RETURN NEW;
  END IF;
  SELECT id INTO v_id FROM public.fornecedores
    WHERE criado_por = NEW.criado_por AND lower(btrim(nome)) = lower(v_nome)
    LIMIT 1;
  IF v_id IS NULL THEN
    INSERT INTO public.fornecedores (nome, criado_por)
    VALUES (v_nome, NEW.criado_por)
    RETURNING id INTO v_id;
  END IF;
  NEW.fornecedor_id := v_id;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_notas_vincular_fornecedor ON public.notas_fiscais;
CREATE TRIGGER trg_notas_vincular_fornecedor
  BEFORE INSERT OR UPDATE OF fornecedor, fornecedor_id ON public.notas_fiscais
  FOR EACH ROW EXECUTE FUNCTION public.vincular_fornecedor();

DROP TRIGGER IF EXISTS trg_canhotos_vincular_fornecedor ON public.canhotos_retidos;
CREATE TRIGGER trg_canhotos_vincular_fornecedor
  BEFORE INSERT OR UPDATE OF fornecedor, fornecedor_id ON public.canhotos_retidos
  FOR EACH ROW EXECUTE FUNCTION public.vincular_fornecedor();

-- Backfill existente
INSERT INTO public.fornecedores (nome, criado_por)
SELECT DISTINCT btrim(fornecedor), criado_por
FROM public.notas_fiscais
WHERE btrim(fornecedor) <> ''
ON CONFLICT DO NOTHING;

INSERT INTO public.fornecedores (nome, criado_por)
SELECT DISTINCT btrim(fornecedor), criado_por
FROM public.canhotos_retidos
WHERE btrim(fornecedor) <> ''
ON CONFLICT DO NOTHING;

UPDATE public.notas_fiscais n
SET fornecedor_id = f.id
FROM public.fornecedores f
WHERE n.fornecedor_id IS NULL
  AND f.criado_por = n.criado_por
  AND lower(btrim(f.nome)) = lower(btrim(n.fornecedor));

UPDATE public.canhotos_retidos c
SET fornecedor_id = f.id
FROM public.fornecedores f
WHERE c.fornecedor_id IS NULL
  AND f.criado_por = c.criado_por
  AND lower(btrim(f.nome)) = lower(btrim(c.fornecedor));

-- =========================================================
-- 6) PAGAMENTOS (processo de descarga)
-- =========================================================
DO $$ BEGIN
  CREATE TYPE public.pagamento_status AS ENUM ('pendente', 'pago', 'cancelado');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS public.pagamentos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  canhoto_id uuid REFERENCES public.canhotos_retidos(id) ON DELETE CASCADE,
  nota_id uuid REFERENCES public.notas_fiscais(id) ON DELETE SET NULL,
  fornecedor_id uuid REFERENCES public.fornecedores(id) ON DELETE SET NULL,
  empresa_id uuid REFERENCES public.empresas(id) ON DELETE SET NULL,
  criado_por uuid NOT NULL,
  valor numeric(14,2) NOT NULL DEFAULT 0,
  descricao text,
  status public.pagamento_status NOT NULL DEFAULT 'pendente',
  vencimento date,
  pago_em timestamptz,
  metodo text,
  comprovante_path text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.pagamentos TO authenticated;
GRANT ALL ON public.pagamentos TO service_role;
ALTER TABLE public.pagamentos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "pagamentos_owner_all" ON public.pagamentos
  FOR ALL TO authenticated
  USING (auth.uid() = criado_por) WITH CHECK (auth.uid() = criado_por);
CREATE INDEX IF NOT EXISTS idx_pagamentos_canhoto ON public.pagamentos(canhoto_id);
CREATE INDEX IF NOT EXISTS idx_pagamentos_nota ON public.pagamentos(nota_id);
CREATE INDEX IF NOT EXISTS idx_pagamentos_status ON public.pagamentos(status);
CREATE TRIGGER trg_pagamentos_updated BEFORE UPDATE ON public.pagamentos
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- =========================================================
-- 7) AUDITORIA (rastreamento genérico)
-- =========================================================
CREATE TABLE IF NOT EXISTS public.auditoria (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ator uuid,
  entidade text NOT NULL,
  entidade_id uuid,
  acao text NOT NULL,
  dados_antes jsonb,
  dados_depois jsonb,
  empresa_id uuid REFERENCES public.empresas(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.auditoria TO authenticated;
GRANT ALL ON public.auditoria TO service_role;
ALTER TABLE public.auditoria ENABLE ROW LEVEL SECURITY;
CREATE POLICY "auditoria_self_read" ON public.auditoria
  FOR SELECT TO authenticated USING (auth.uid() = ator);
CREATE POLICY "auditoria_self_insert" ON public.auditoria
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = ator);
CREATE INDEX IF NOT EXISTS idx_auditoria_entidade ON public.auditoria(entidade, entidade_id);
CREATE INDEX IF NOT EXISTS idx_auditoria_ator ON public.auditoria(ator);
