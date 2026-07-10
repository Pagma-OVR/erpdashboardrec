
-- Enum de status
DO $$ BEGIN
  CREATE TYPE public.avaria_status AS ENUM (
    'aguardando_analise','separado','aguardando_devolucao','devolvido','descartado','finalizado'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.avaria_origem AS ENUM (
    'cd','loja','fornecedor','transporte','outro'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Tabela principal
CREATE TABLE public.avarias (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  criado_por uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  data_registro timestamptz NOT NULL DEFAULT now(),
  fornecedor text NOT NULL,
  fornecedor_id uuid REFERENCES public.fornecedores(id) ON DELETE SET NULL,
  produto text NOT NULL,
  codigo text,
  quantidade_total numeric(14,3) NOT NULL DEFAULT 0,
  quantidade_aproveitavel numeric(14,3) NOT NULL DEFAULT 0,
  quantidade_descarte numeric(14,3) NOT NULL DEFAULT 0,
  origem public.avaria_origem NOT NULL DEFAULT 'cd',
  motivo text,
  observacoes text,
  responsavel text,
  status public.avaria_status NOT NULL DEFAULT 'aguardando_analise',
  finalizada_em timestamptz,
  nota_id uuid REFERENCES public.notas_fiscais(id) ON DELETE SET NULL,
  canhoto_id uuid REFERENCES public.canhotos_retidos(id) ON DELETE SET NULL,
  pagamento_id uuid REFERENCES public.pagamentos(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.avarias TO authenticated;
GRANT ALL ON public.avarias TO service_role;
ALTER TABLE public.avarias ENABLE ROW LEVEL SECURITY;

CREATE POLICY "avarias_owner_select" ON public.avarias FOR SELECT TO authenticated
  USING (auth.uid() = criado_por);
CREATE POLICY "avarias_owner_insert" ON public.avarias FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = criado_por);
CREATE POLICY "avarias_owner_update" ON public.avarias FOR UPDATE TO authenticated
  USING (auth.uid() = criado_por) WITH CHECK (auth.uid() = criado_por);
CREATE POLICY "avarias_owner_delete" ON public.avarias FOR DELETE TO authenticated
  USING (auth.uid() = criado_por);

CREATE INDEX avarias_criado_por_idx ON public.avarias(criado_por);
CREATE INDEX avarias_status_idx ON public.avarias(status);
CREATE INDEX avarias_data_registro_idx ON public.avarias(data_registro DESC);

CREATE TRIGGER avarias_set_updated_at
  BEFORE UPDATE ON public.avarias
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Fotos
CREATE TABLE public.avaria_fotos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  avaria_id uuid NOT NULL REFERENCES public.avarias(id) ON DELETE CASCADE,
  criado_por uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  path text NOT NULL,
  nome text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.avaria_fotos TO authenticated;
GRANT ALL ON public.avaria_fotos TO service_role;
ALTER TABLE public.avaria_fotos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "avaria_fotos_owner_all" ON public.avaria_fotos FOR ALL TO authenticated
  USING (auth.uid() = criado_por) WITH CHECK (auth.uid() = criado_por);
CREATE INDEX avaria_fotos_avaria_idx ON public.avaria_fotos(avaria_id);

-- Histórico
CREATE TABLE public.avaria_historico (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  avaria_id uuid NOT NULL REFERENCES public.avarias(id) ON DELETE CASCADE,
  criado_por uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  acao text NOT NULL,
  campo text,
  valor_anterior text,
  valor_novo text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.avaria_historico TO authenticated;
GRANT ALL ON public.avaria_historico TO service_role;
ALTER TABLE public.avaria_historico ENABLE ROW LEVEL SECURITY;
CREATE POLICY "avaria_historico_owner_select" ON public.avaria_historico FOR SELECT TO authenticated
  USING (auth.uid() = criado_por);
CREATE POLICY "avaria_historico_owner_insert" ON public.avaria_historico FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = criado_por);
CREATE INDEX avaria_historico_avaria_idx ON public.avaria_historico(avaria_id, created_at DESC);

-- Trigger de histórico e auto finalização
CREATE OR REPLACE FUNCTION public.registrar_historico_avaria()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  campos TEXT[] := ARRAY['status','produto','fornecedor','origem','quantidade_total','quantidade_aproveitavel','quantidade_descarte','motivo','observacoes','responsavel','codigo'];
  c TEXT; vo TEXT; vn TEXT;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    FOREACH c IN ARRAY campos LOOP
      EXECUTE format('SELECT ($1).%I::text, ($2).%I::text', c, c) INTO vo, vn USING OLD, NEW;
      IF vo IS DISTINCT FROM vn THEN
        INSERT INTO public.avaria_historico (avaria_id, criado_por, acao, campo, valor_anterior, valor_novo)
        VALUES (NEW.id, COALESCE(auth.uid(), NEW.criado_por),
                CASE WHEN c='status' THEN 'status' ELSE 'alteracao' END,
                c, vo, vn);
      END IF;
    END LOOP;
    IF NEW.status = 'finalizado' AND OLD.status IS DISTINCT FROM NEW.status AND NEW.finalizada_em IS NULL THEN
      NEW.finalizada_em := now();
    END IF;
  ELSIF TG_OP = 'INSERT' THEN
    INSERT INTO public.avaria_historico (avaria_id, criado_por, acao, campo, valor_anterior, valor_novo)
    VALUES (NEW.id, NEW.criado_por, 'criacao', NULL, NULL, NULL);
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER avarias_historico
  BEFORE INSERT OR UPDATE ON public.avarias
  FOR EACH ROW EXECUTE FUNCTION public.registrar_historico_avaria();
