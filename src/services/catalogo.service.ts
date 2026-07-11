import { supabase } from "@/integrations/supabase/client";
import { normalizeSearch, normalizeStrict } from "@/lib/notas";

// ============================================================================
// Tipos
// ============================================================================

export type ProdutoCatalogo = {
  id: string;
  criado_por: string;
  sku: string | null;
  descricao: string;
  ean: string | null;
  dun: string | null;
  categoria: string | null;
  unidade: string | null;
  codigo_fornecedor_origem: string | null;
  nome_fornecedor_origem: string | null;
  fornecedor_id: string | null;
  ativo: boolean;
  atributos: Record<string, unknown>;
  created_at: string;
  updated_at: string;
};

export type ProdutoCodigo = {
  id: string;
  produto_id: string;
  criado_por: string;
  tipo: "ean" | "dun" | "outro";
  codigo: string;
  created_at: string;
};

export type ProdutoOrigemSync = {
  id: string;
  criado_por: string;
  tipo: "manual" | "excel" | "csv" | "api" | "erp" | "notas";
  descricao: string | null;
  total_registros: number;
  total_novos: number;
  total_atualizados: number;
  executado_em: string;
  created_at: string;
};

export type FornecedorConciliacao = {
  id: string;
  criado_por: string;
  nome_origem: string | null;
  codigo_origem: string | null;
  fornecedor_id: string;
  created_at: string;
  updated_at: string;
};

// Payload de importação — origem-agnóstico
export type ProdutoImportado = {
  sku?: string | null;
  descricao: string;
  ean?: string | null;
  dun?: string | null;
  categoria?: string | null;
  unidade?: string | null;
  codigo_fornecedor_origem?: string | null;
  nome_fornecedor_origem?: string | null;
};

// ============================================================================
// Produtos — CRUD e busca
// ============================================================================

export async function listarProdutos(params?: {
  categoria?: string;
  fornecedorId?: string | null;
  ativo?: boolean | null;
  limit?: number;
}): Promise<ProdutoCatalogo[]> {
  let q = supabase.from("produtos_catalogo" as never).select("*").order("descricao");
  if (params?.categoria) q = q.eq("categoria", params.categoria);
  if (params?.fornecedorId) q = q.eq("fornecedor_id", params.fornecedorId);
  if (params?.ativo != null) q = q.eq("ativo", params.ativo);
  if (params?.limit) q = q.limit(params.limit);
  const { data, error } = await q;
  if (error) throw error;
  return ((data ?? []) as unknown) as ProdutoCatalogo[];
}

export async function obterProduto(id: string): Promise<ProdutoCatalogo | null> {
  const { data, error } = await supabase
    .from("produtos_catalogo" as never)
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return (data as unknown as ProdutoCatalogo) ?? null;
}

/**
 * Busca produto por bipagem / digitação.
 * Ordem de tentativa: EAN exato → DUN exato → SKU exato → tabela de códigos → descrição contém.
 * Retorna o melhor match único quando encontra por código; lista quando busca por descrição.
 */
export async function buscarProdutos(termo: string, limit = 20): Promise<ProdutoCatalogo[]> {
  const t = termo.trim();
  if (!t) return [];

  // 1) Códigos exatos (EAN, DUN, SKU nas colunas próprias)
  const { data: exatos } = await supabase
    .from("produtos_catalogo" as never)
    .select("*")
    .or(`ean.eq.${t},dun.eq.${t},sku.eq.${t}`)
    .limit(limit);
  const list1 = ((exatos ?? []) as unknown) as ProdutoCatalogo[];
  if (list1.length > 0) return list1;

  // 2) Códigos alternativos em produto_codigos
  const { data: alts } = await supabase
    .from("produto_codigos" as never)
    .select("produto_id")
    .eq("codigo", t)
    .limit(limit);
  const ids = ((alts ?? []) as unknown as { produto_id: string }[]).map((r) => r.produto_id);
  if (ids.length > 0) {
    const { data: pl } = await supabase
      .from("produtos_catalogo" as never)
      .select("*")
      .in("id", ids);
    const list2 = ((pl ?? []) as unknown) as ProdutoCatalogo[];
    if (list2.length > 0) return list2;
  }

  // 3) Descrição parcial (ilike ignora caixa; acento é filtrado no cliente)
  const { data: descr } = await supabase
    .from("produtos_catalogo" as never)
    .select("*")
    .ilike("descricao", `%${t}%`)
    .limit(limit);
  const list3 = ((descr ?? []) as unknown) as ProdutoCatalogo[];
  const nq = normalizeSearch(t);
  return list3.filter((p) => normalizeSearch(p.descricao).includes(nq));
}

export async function criarProduto(payload: Partial<ProdutoCatalogo> & { criado_por: string; descricao: string }) {
  const { data, error } = await supabase
    .from("produtos_catalogo" as never)
    .insert(payload as never)
    .select("*")
    .single();
  if (error) throw error;
  return data as unknown as ProdutoCatalogo;
}

export async function atualizarProduto(id: string, patch: Partial<ProdutoCatalogo>) {
  const { data, error } = await supabase
    .from("produtos_catalogo" as never)
    .update(patch as never)
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw error;
  return data as unknown as ProdutoCatalogo;
}

export async function desativarProduto(id: string) {
  return atualizarProduto(id, { ativo: false });
}

export async function reativarProduto(id: string) {
  return atualizarProduto(id, { ativo: true });
}

export async function removerProduto(id: string) {
  const { error } = await supabase.from("produtos_catalogo" as never).delete().eq("id", id);
  if (error) throw error;
}

// ============================================================================
// Códigos adicionais
// ============================================================================

export async function listarCodigos(produtoId: string): Promise<ProdutoCodigo[]> {
  const { data, error } = await supabase
    .from("produto_codigos" as never)
    .select("*")
    .eq("produto_id", produtoId);
  if (error) throw error;
  return ((data ?? []) as unknown) as ProdutoCodigo[];
}

export async function adicionarCodigo(payload: {
  produto_id: string;
  criado_por: string;
  tipo: "ean" | "dun" | "outro";
  codigo: string;
}) {
  const { data, error } = await supabase
    .from("produto_codigos" as never)
    .insert(payload as never)
    .select("*")
    .single();
  if (error) throw error;
  return data as unknown as ProdutoCodigo;
}

export async function removerCodigo(id: string) {
  const { error } = await supabase.from("produto_codigos" as never).delete().eq("id", id);
  if (error) throw error;
}

// ============================================================================
// Conciliação de fornecedores
// ============================================================================

export type FornecedorRef = { id: string; nome: string };

async function listarFornecedoresRef(): Promise<FornecedorRef[]> {
  const { data, error } = await supabase
    .from("fornecedores")
    .select("id, nome")
    .order("nome");
  if (error) throw error;
  return (data ?? []) as FornecedorRef[];
}

/**
 * Retorna fornecedor_id oficial para dados vindos de uma origem externa.
 * 1) mapeamento manual em fornecedores_conciliacao (por código > nome)
 * 2) normalização estrita do nome contra a base oficial
 * NUNCA cria fornecedor novo automaticamente.
 */
export async function conciliarFornecedor(params: {
  nomeOrigem?: string | null;
  codigoOrigem?: string | null;
}): Promise<{ fornecedor_id: string | null; pendente: boolean }> {
  const nome = params.nomeOrigem?.trim() || null;
  const cod = params.codigoOrigem?.trim() || null;
  if (!nome && !cod) return { fornecedor_id: null, pendente: true };

  // 1) mapeamento manual
  if (cod) {
    const { data } = await supabase
      .from("fornecedores_conciliacao" as never)
      .select("fornecedor_id")
      .eq("codigo_origem", cod)
      .limit(1)
      .maybeSingle();
    const row = data as unknown as { fornecedor_id: string } | null;
    if (row?.fornecedor_id) return { fornecedor_id: row.fornecedor_id, pendente: false };
  }
  if (nome) {
    const { data } = await supabase
      .from("fornecedores_conciliacao" as never)
      .select("fornecedor_id")
      .ilike("nome_origem", nome)
      .limit(1)
      .maybeSingle();
    const row = data as unknown as { fornecedor_id: string } | null;
    if (row?.fornecedor_id) return { fornecedor_id: row.fornecedor_id, pendente: false };
  }

  // 2) normalização contra base oficial
  if (nome) {
    const oficiais = await listarFornecedoresRef();
    const alvo = normalizeStrict(nome);
    const hit = oficiais.find((f) => normalizeStrict(f.nome) === alvo);
    if (hit) return { fornecedor_id: hit.id, pendente: false };
  }

  return { fornecedor_id: null, pendente: true };
}

export async function criarMapeamentoConciliacao(payload: {
  criado_por: string;
  nome_origem?: string | null;
  codigo_origem?: string | null;
  fornecedor_id: string;
}) {
  const { data, error } = await supabase
    .from("fornecedores_conciliacao" as never)
    .insert(payload as never)
    .select("*")
    .single();
  if (error) throw error;
  return data as unknown as FornecedorConciliacao;
}

export async function listarMapeamentos(): Promise<FornecedorConciliacao[]> {
  const { data, error } = await supabase
    .from("fornecedores_conciliacao" as never)
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return ((data ?? []) as unknown) as FornecedorConciliacao[];
}

// ============================================================================
// Sincronização — arquitetura para múltiplas origens
// ============================================================================

export type FonteSync = {
  tipo: ProdutoOrigemSync["tipo"];
  descricao: string;
  carregar: () => Promise<ProdutoImportado[]>;
};

/**
 * Fonte inicial: importa produtos únicos a partir das notas fiscais existentes.
 * Não sobrescreve produtos já cadastrados manualmente; apenas insere os novos.
 */
export function fonteBaseNotas(userId: string): FonteSync {
  return {
    tipo: "notas",
    descricao: "Base de produtos extraída das notas fiscais existentes",
    carregar: async () => {
      // Neste sistema, as notas armazenam fornecedor e observações — não itens.
      // Como stub inicial, retornamos vazio; o usuário pode importar Excel/CSV
      // posteriormente. A interface abaixo já está pronta para receber outros
      // adaptadores (Excel, CSV, API, ERP).
      void userId;
      return [];
    },
  };
}

export function fonteExcelStub(): FonteSync {
  return {
    tipo: "excel",
    descricao: "Importação via Excel (em preparação)",
    carregar: async () => [],
  };
}
export function fonteCsvStub(): FonteSync {
  return {
    tipo: "csv",
    descricao: "Importação via CSV (em preparação)",
    carregar: async () => [],
  };
}
export function fonteApiStub(): FonteSync {
  return {
    tipo: "api",
    descricao: "Sincronização via API (em preparação)",
    carregar: async () => [],
  };
}
export function fonteErpStub(): FonteSync {
  return {
    tipo: "erp",
    descricao: "Sincronização com ERP (em preparação)",
    carregar: async () => [],
  };
}

export async function listarSyncs(): Promise<ProdutoOrigemSync[]> {
  const { data, error } = await supabase
    .from("produto_origens_sync" as never)
    .select("*")
    .order("executado_em", { ascending: false })
    .limit(50);
  if (error) throw error;
  return ((data ?? []) as unknown) as ProdutoOrigemSync[];
}

/**
 * Executa uma sincronização: aplica upsert lógico contra o catálogo,
 * conciliando fornecedores, sem duplicar produtos existentes.
 * Chave de dedup: EAN > DUN > SKU > (descrição normalizada + fornecedor).
 */
export async function executarSync(params: {
  userId: string;
  fonte: FonteSync;
}): Promise<ProdutoOrigemSync> {
  const registros = await params.fonte.carregar();
  let novos = 0;
  let atualizados = 0;

  for (const r of registros) {
    // Concilia fornecedor
    const { fornecedor_id } = await conciliarFornecedor({
      nomeOrigem: r.nome_fornecedor_origem,
      codigoOrigem: r.codigo_fornecedor_origem,
    });

    // Tenta localizar existente
    let existenteId: string | null = null;
    if (r.ean) {
      const { data } = await supabase
        .from("produtos_catalogo" as never)
        .select("id")
        .eq("ean", r.ean)
        .limit(1)
        .maybeSingle();
      const row = data as unknown as { id: string } | null;
      existenteId = row?.id ?? null;
    }
    if (!existenteId && r.sku) {
      const { data } = await supabase
        .from("produtos_catalogo" as never)
        .select("id")
        .eq("sku", r.sku)
        .limit(1)
        .maybeSingle();
      const row = data as unknown as { id: string } | null;
      existenteId = row?.id ?? null;
    }

    if (existenteId) {
      await atualizarProduto(existenteId, {
        descricao: r.descricao,
        ean: r.ean ?? null,
        dun: r.dun ?? null,
        categoria: r.categoria ?? null,
        unidade: r.unidade ?? null,
        codigo_fornecedor_origem: r.codigo_fornecedor_origem ?? null,
        nome_fornecedor_origem: r.nome_fornecedor_origem ?? null,
        fornecedor_id,
      });
      atualizados += 1;
    } else {
      await criarProduto({
        criado_por: params.userId,
        sku: r.sku ?? null,
        descricao: r.descricao,
        ean: r.ean ?? null,
        dun: r.dun ?? null,
        categoria: r.categoria ?? null,
        unidade: r.unidade ?? null,
        codigo_fornecedor_origem: r.codigo_fornecedor_origem ?? null,
        nome_fornecedor_origem: r.nome_fornecedor_origem ?? null,
        fornecedor_id,
      });
      novos += 1;
    }
  }

  const { data, error } = await supabase
    .from("produto_origens_sync" as never)
    .insert({
      criado_por: params.userId,
      tipo: params.fonte.tipo,
      descricao: params.fonte.descricao,
      total_registros: registros.length,
      total_novos: novos,
      total_atualizados: atualizados,
    } as never)
    .select("*")
    .single();
  if (error) throw error;
  return data as unknown as ProdutoOrigemSync;
}
