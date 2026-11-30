-- Cargas de recebimento, devoluções no ato e status de canhoto
CREATE TYPE public.carga_status AS ENUM ('aguardando_triagem','em_triagem','em_doca','em_conferencia','com_divergencia','finalizada','cancelada');
CREATE TYPE public.devolucao_tipo AS ENUM ('total','parcial');
CREATE TYPE public.devolucao_motivo AS ENUM ('pedido_inexistente','divergencia_preco','divergencia_fiscal','falta','sobra','avaria_transporte','validade','inversao_produto','outro');
CREATE TYPE public.canhoto_status AS ENUM ('pendente','retido_fisico','digitalizado','enviado_financeiro');

CREATE TABLE public.cargas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  criado_por uuid NOT NULL DEFAULT auth.uid(),
  fornecedor text NOT NULL,
  fornecedor_id uuid REFERENCES public.fornecedores(id) ON DELETE SET NULL,
  placa text,
  motorista text,
  tipo_veiculo text,
  transportadora text,
  doca text,
  volumes integer,
  peso numeric,
  observacoes text,
  status public.carga_status NOT NULL DEFAULT 'aguardando_triagem',
  chegada_em timestamptz NOT NULL DEFAULT now(),
  triagem_inicio_em timestamptz,
  liberacao_doca_em timestamptz,
  conferencia_inicio_em timestamptz,
  conferencia_fim_em timestamptz,
  saida_em timestamptz,
  conferente text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.cargas TO authenticated;
GRANT ALL ON public.cargas TO service_role;
ALTER TABLE public.cargas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "cargas_select" ON public.cargas FOR SELECT TO authenticated USING (criado_por = (select auth.uid()));
CREATE POLICY "cargas_insert" ON public.cargas FOR INSERT TO authenticated WITH CHECK (criado_por = (select auth.uid()));
CREATE POLICY "cargas_update" ON public.cargas FOR UPDATE TO authenticated USING (criado_por = (select auth.uid())) WITH CHECK (criado_por = (select auth.uid()));
CREATE POLICY "cargas_delete" ON public.cargas FOR DELETE TO authenticated USING (criado_por = (select auth.uid()));
CREATE INDEX cargas_user_chegada_idx ON public.cargas (criado_por, chegada_em DESC);
CREATE INDEX cargas_status_idx ON public.cargas (status);
CREATE INDEX cargas_fornecedor_id_idx ON public.cargas (fornecedor_id);

CREATE TABLE public.carga_eventos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  carga_id uuid NOT NULL REFERENCES public.cargas(id) ON DELETE CASCADE,
  criado_por uuid NOT NULL,
  status_anterior public.carga_status,
  status_novo public.carga_status NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT ON public.carga_eventos TO authenticated;
GRANT ALL ON public.carga_eventos TO service_role;
ALTER TABLE public.carga_eventos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "carga_eventos_select" ON public.carga_eventos FOR SELECT TO authenticated USING (criado_por = (select auth.uid()));
CREATE POLICY "carga_eventos_insert" ON public.carga_eventos FOR INSERT TO authenticated WITH CHECK (criado_por = (select auth.uid()));
CREATE INDEX carga_eventos_carga_idx ON public.carga_eventos (carga_id, created_at);
CREATE INDEX carga_eventos_user_idx ON public.carga_eventos (criado_por);

CREATE OR REPLACE FUNCTION public.cargas_registrar_evento()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.carga_eventos (carga_id, criado_por, status_anterior, status_novo) VALUES (NEW.id, NEW.criado_por, NULL, NEW.status);
  ELSIF NEW.status IS DISTINCT FROM OLD.status THEN
    INSERT INTO public.carga_eventos (carga_id, criado_por, status_anterior, status_novo) VALUES (NEW.id, NEW.criado_por, OLD.status, NEW.status);
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER cargas_evento_trg AFTER INSERT OR UPDATE ON public.cargas FOR EACH ROW EXECUTE FUNCTION public.cargas_registrar_evento();

CREATE OR REPLACE FUNCTION public.cargas_touch()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END $$;
CREATE TRIGGER cargas_touch_trg BEFORE UPDATE ON public.cargas FOR EACH ROW EXECUTE FUNCTION public.cargas_touch();

ALTER TABLE public.notas_fiscais ADD COLUMN carga_id uuid REFERENCES public.cargas(id) ON DELETE SET NULL;
ALTER TABLE public.notas_fiscais ADD COLUMN canhoto_status public.canhoto_status NOT NULL DEFAULT 'pendente';
CREATE INDEX notas_fiscais_carga_idx ON public.notas_fiscais (carga_id);

CREATE TABLE public.devolucoes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  criado_por uuid NOT NULL DEFAULT auth.uid(),
  carga_id uuid NOT NULL REFERENCES public.cargas(id) ON DELETE CASCADE,
  nota_id uuid REFERENCES public.notas_fiscais(id) ON DELETE SET NULL,
  tipo public.devolucao_tipo NOT NULL DEFAULT 'parcial',
  motivo public.devolucao_motivo NOT NULL,
  valor numeric,
  observacoes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.devolucoes TO authenticated;
GRANT ALL ON public.devolucoes TO service_role;
ALTER TABLE public.devolucoes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "devolucoes_select" ON public.devolucoes FOR SELECT TO authenticated USING (criado_por = (select auth.uid()));
CREATE POLICY "devolucoes_insert" ON public.devolucoes FOR INSERT TO authenticated WITH CHECK (criado_por = (select auth.uid()));
CREATE POLICY "devolucoes_update" ON public.devolucoes FOR UPDATE TO authenticated USING (criado_por = (select auth.uid())) WITH CHECK (criado_por = (select auth.uid()));
CREATE POLICY "devolucoes_delete" ON public.devolucoes FOR DELETE TO authenticated USING (criado_por = (select auth.uid()));
CREATE INDEX devolucoes_user_created_idx ON public.devolucoes (criado_por, created_at DESC);
CREATE INDEX devolucoes_carga_idx ON public.devolucoes (carga_id);
CREATE INDEX devolucoes_nota_idx ON public.devolucoes (nota_id);

CREATE TABLE public.devolucao_itens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  criado_por uuid NOT NULL DEFAULT auth.uid(),
  devolucao_id uuid NOT NULL REFERENCES public.devolucoes(id) ON DELETE CASCADE,
  produto_id uuid REFERENCES public.produtos_catalogo(id) ON DELETE SET NULL,
  sku text,
  ean text,
  descricao text NOT NULL,
  quantidade numeric NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.devolucao_itens TO authenticated;
GRANT ALL ON public.devolucao_itens TO service_role;
ALTER TABLE public.devolucao_itens ENABLE ROW LEVEL SECURITY;
CREATE POLICY "devolucao_itens_select" ON public.devolucao_itens FOR SELECT TO authenticated USING (criado_por = (select auth.uid()));
CREATE POLICY "devolucao_itens_insert" ON public.devolucao_itens FOR INSERT TO authenticated WITH CHECK (criado_por = (select auth.uid()));
CREATE POLICY "devolucao_itens_update" ON public.devolucao_itens FOR UPDATE TO authenticated USING (criado_por = (select auth.uid())) WITH CHECK (criado_por = (select auth.uid()));
CREATE POLICY "devolucao_itens_delete" ON public.devolucao_itens FOR DELETE TO authenticated USING (criado_por = (select auth.uid()));
CREATE INDEX devolucao_itens_dev_idx ON public.devolucao_itens (devolucao_id);
CREATE INDEX devolucao_itens_produto_idx ON public.devolucao_itens (produto_id);
CREATE INDEX devolucao_itens_user_idx ON public.devolucao_itens (criado_por);

CREATE TABLE public.devolucao_fotos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  criado_por uuid NOT NULL DEFAULT auth.uid(),
  devolucao_id uuid NOT NULL REFERENCES public.devolucoes(id) ON DELETE CASCADE,
  path text NOT NULL,
  nome text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, DELETE ON public.devolucao_fotos TO authenticated;
GRANT ALL ON public.devolucao_fotos TO service_role;
ALTER TABLE public.devolucao_fotos ENABLE ROW LEVEL SECURITY;
CREATE POLICY "devolucao_fotos_select" ON public.devolucao_fotos FOR SELECT TO authenticated USING (criado_por = (select auth.uid()));
CREATE POLICY "devolucao_fotos_insert" ON public.devolucao_fotos FOR INSERT TO authenticated WITH CHECK (criado_por = (select auth.uid()));
CREATE POLICY "devolucao_fotos_delete" ON public.devolucao_fotos FOR DELETE TO authenticated USING (criado_por = (select auth.uid()));
CREATE INDEX devolucao_fotos_dev_idx ON public.devolucao_fotos (devolucao_id);
CREATE INDEX devolucao_fotos_user_idx ON public.devolucao_fotos (criado_por);

INSERT INTO storage.buckets (id, name, public) VALUES ('devolucao-fotos', 'devolucao-fotos', false) ON CONFLICT (id) DO NOTHING;
CREATE POLICY "devolucao_fotos_obj_select" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'devolucao-fotos' AND (storage.foldername(name))[1] = (select auth.uid())::text);
CREATE POLICY "devolucao_fotos_obj_insert" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'devolucao-fotos' AND (storage.foldername(name))[1] = (select auth.uid())::text);
CREATE POLICY "devolucao_fotos_obj_delete" ON storage.objects FOR DELETE TO authenticated USING (bucket_id = 'devolucao-fotos' AND (storage.foldername(name))[1] = (select auth.uid())::text);
