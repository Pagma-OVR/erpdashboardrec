ALTER TABLE public.canhotos_retidos
  ADD COLUMN IF NOT EXISTS nota_id uuid REFERENCES public.notas_fiscais(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS canhotos_retidos_nota_id_idx ON public.canhotos_retidos(nota_id);
CREATE INDEX IF NOT EXISTS canhotos_retidos_criado_por_idx ON public.canhotos_retidos(criado_por);