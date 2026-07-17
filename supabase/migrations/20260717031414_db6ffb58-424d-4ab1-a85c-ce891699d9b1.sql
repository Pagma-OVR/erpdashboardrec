
-- 1) Simplificar código do palete para PALETE-001
ALTER TABLE public.paletes ALTER COLUMN codigo DROP DEFAULT;

-- Renumerar paletes existentes por ordem de criação, por usuário
WITH ordenados AS (
  SELECT id, row_number() OVER (PARTITION BY criado_por ORDER BY created_at) AS n
  FROM public.paletes
)
UPDATE public.paletes p
SET codigo = 'PALETE-' || lpad(o.n::text, 3, '0')
FROM ordenados o
WHERE p.id = o.id;

-- Recriar sequência a partir do maior número existente
DROP SEQUENCE IF EXISTS public.palete_codigo_seq;
CREATE SEQUENCE public.palete_codigo_seq;
SELECT setval('public.palete_codigo_seq',
  GREATEST(
    (SELECT COALESCE(MAX((regexp_replace(codigo, '\D', '', 'g'))::int), 0) FROM public.paletes),
    1
  ),
  true
);

GRANT USAGE, SELECT, UPDATE ON SEQUENCE public.palete_codigo_seq TO authenticated;
GRANT ALL ON SEQUENCE public.palete_codigo_seq TO service_role;

ALTER TABLE public.paletes
  ALTER COLUMN codigo SET DEFAULT ('PALETE-' || lpad(nextval('public.palete_codigo_seq')::text, 3, '0'));

-- 2) Nova coluna: notas fiscais com a loja faturada por NF
ALTER TABLE public.paletes
  ADD COLUMN IF NOT EXISTS notas_faturamento jsonb NOT NULL DEFAULT '[]'::jsonb;
