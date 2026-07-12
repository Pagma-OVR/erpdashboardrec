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
  shelf_life?: string | null;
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

export type CampoImportacao =
  | "sku"
  | "descricao"
  | "ean"
  | "dun"
  | "categoria"
  | "unidade"
  | "codigo_fornecedor_origem"
  | "nome_fornecedor_origem";

export type MapeamentoColunas = Partial<Record<CampoImportacao, string | null>>;

export type ErroLinha = { linha: number; motivo: string };

export type ResultadoSync = {
  registro: ProdutoOrigemSync;
  total: number;
  novos: number;
  atualizados: number;
  ignorados: number;
  erros: ErroLinha[];
};

/**
 * Sinônimos conhecidos para reconhecimento automático de cabeçalhos.
 * A comparação é feita depois de normalizar (lower, sem acento, sem pontuação).
 */
export const SINONIMOS_CAMPO: Record<CampoImportacao, string[]> = {
  sku: ["sku", "codigo", "codigo produto", "cod produto", "cod. produto", "item", "codigo item", "codigo interno", "ref", "referencia"],
  descricao: ["descricao", "descricao produto", "produto", "nome", "nome produto", "descricao do produto"],
  ean: ["ean", "gtin", "gtin13", "gtin 13", "codigo de barras", "codigo barras", "codigo barra", "cod barras", "barras"],
  dun: ["dun", "dun14", "gtin caixa", "gtin14", "gtin 14", "codigo caixa", "cod caixa", "codigo dun"],
  categoria: ["categoria", "familia", "grupo", "departamento", "secao"],
  unidade: ["unidade", "un", "und", "unid", "unidade medida", "u.m.", "um"],
  codigo_fornecedor_origem: ["codigo fornecedor", "cod fornecedor", "cod. fornecedor", "codigo fabricante", "cnpj", "cnpj fornecedor"],
  nome_fornecedor_origem: ["fornecedor", "nome fornecedor", "razao social", "fabricante", "marca"],
};

export const LABEL_CAMPO: Record<CampoImportacao, string> = {
  sku: "SKU",
  descricao: "Descrição",
  ean: "EAN",
  dun: "DUN",
  categoria: "Categoria",
  unidade: "Unidade",
  codigo_fornecedor_origem: "Código do fornecedor",
  nome_fornecedor_origem: "Fornecedor",
};

function normHeader(s: string): string {
  return normalizeStrict(s ?? "").replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
}

/**
 * Identifica automaticamente qual cabeçalho da planilha corresponde a cada campo.
 * Tolera diferenças de caixa, acentos, espaços e pontuação.
 */
export function identificarColunas(headers: string[]): MapeamentoColunas {
  const normalized = headers.map((h) => ({ raw: h, n: normHeader(h) }));
  const usados = new Set<string>();
  const mapa: MapeamentoColunas = {};
  (Object.keys(SINONIMOS_CAMPO) as CampoImportacao[]).forEach((campo) => {
    const sinos = SINONIMOS_CAMPO[campo].map(normHeader);
    let hit = normalized.find((h) => !usados.has(h.raw) && sinos.includes(h.n));
    if (!hit) {
      hit = normalized.find(
        (h) => !usados.has(h.raw) && sinos.some((s) => s && (h.n === s || h.n.includes(s) || s.includes(h.n))),
      );
    }
    if (hit) {
      mapa[campo] = hit.raw;
      usados.add(hit.raw);
    } else {
      mapa[campo] = null;
    }
  });
  return mapa;
}

/**
 * Lê um arquivo .xlsx e devolve cabeçalhos + linhas cruas.
 * Ignora linhas totalmente vazias.
 */
export async function parseExcel(file: File): Promise<{ headers: string[]; rows: Record<string, unknown>[] }> {
  const XLSX = await import("xlsx");
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: "array" });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  if (!sheet) return { headers: [], rows: [] };
  const raw = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "", raw: false });
  const headers = raw.length > 0 ? Object.keys(raw[0]) : [];
  const rows = raw.filter((r) => Object.values(r).some((v) => String(v ?? "").trim() !== ""));
  return { headers, rows };
}

/**
 * Constrói uma fonte de sincronização a partir de linhas + mapeamento.
 * Reutilizável por qualquer conector (Excel, CSV, API, ERP).
 */
export function criarFonteMapeada(params: {
  tipo: ProdutoOrigemSync["tipo"];
  descricao: string;
  rows: Record<string, unknown>[];
  mapa: MapeamentoColunas;
}): FonteSync {
  return {
    tipo: params.tipo,
    descricao: params.descricao,
    carregar: async () => {
      const get = (row: Record<string, unknown>, campo: CampoImportacao): string | null => {
        const col = params.mapa[campo];
        if (!col) return null;
        const v = row[col];
        const s = v == null ? "" : String(v).trim();
        return s === "" ? null : s;
      };
      return params.rows.map<ProdutoImportado>((row) => ({
        sku: get(row, "sku"),
        descricao: get(row, "descricao") ?? "",
        ean: get(row, "ean"),
        dun: get(row, "dun"),
        categoria: get(row, "categoria"),
        unidade: get(row, "unidade"),
        codigo_fornecedor_origem: get(row, "codigo_fornecedor_origem"),
        nome_fornecedor_origem: get(row, "nome_fornecedor_origem"),
      }));
    },
  };
}

export function fonteBaseNotas(userId: string): FonteSync {
  return {
    tipo: "notas",
    descricao: "Base de produtos extraída das notas fiscais existentes",
    carregar: async () => {
      void userId;
      return [];
    },
  };
}

export function fonteCsvStub(): FonteSync {
  return { tipo: "csv", descricao: "Importação via CSV (em preparação)", carregar: async () => [] };
}
export function fonteApiStub(): FonteSync {
  return { tipo: "api", descricao: "Sincronização via API (em preparação)", carregar: async () => [] };
}
export function fonteErpStub(): FonteSync {
  return { tipo: "erp", descricao: "Sincronização com ERP (em preparação)", carregar: async () => [] };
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

export type IdentificadorPrincipal = "sku" | "ean" | "dun";

/**
 * Executa sincronização com relatório detalhado.
 * - Ignora linhas sem descrição.
 * - Continua em caso de erro numa linha; agrega em `erros`.
 * - Identificador principal padrão é SKU; fallback nos demais códigos.
 */
export async function executarSync(params: {
  userId: string;
  fonte: FonteSync;
  identificadorPrincipal?: IdentificadorPrincipal;
}): Promise<ResultadoSync> {
  const principal = params.identificadorPrincipal ?? "sku";
  const registros = await params.fonte.carregar();
  let novos = 0;
  let atualizados = 0;
  let ignorados = 0;
  const erros: ErroLinha[] = [];

  const acharPor = async (campo: "sku" | "ean" | "dun", valor: string) => {
    const { data } = await supabase
      .from("produtos_catalogo" as never)
      .select("id")
      .eq(campo, valor)
      .limit(1)
      .maybeSingle();
    const row = data as unknown as { id: string } | null;
    return row?.id ?? null;
  };

  for (let i = 0; i < registros.length; i++) {
    const r = registros[i];
    const linha = i + 2;
    try {
      if (!r.descricao || !r.descricao.trim()) {
        ignorados += 1;
        continue;
      }

      const { fornecedor_id } = await conciliarFornecedor({
        nomeOrigem: r.nome_fornecedor_origem,
        codigoOrigem: r.codigo_fornecedor_origem,
      });

      let existenteId: string | null = null;
      const ordem = ([principal, "sku", "ean", "dun"] as const).filter(
        (c, idx, arr) => arr.indexOf(c) === idx,
      );
      for (const campo of ordem) {
        const v = r[campo];
        if (!v) continue;
        existenteId = await acharPor(campo, v);
        if (existenteId) break;
      }

      const payload = {
        descricao: r.descricao,
        sku: r.sku ?? null,
        ean: r.ean ?? null,
        dun: r.dun ?? null,
        categoria: r.categoria ?? null,
        unidade: r.unidade ?? null,
        codigo_fornecedor_origem: r.codigo_fornecedor_origem ?? null,
        nome_fornecedor_origem: r.nome_fornecedor_origem ?? null,
        fornecedor_id,
      };

      if (existenteId) {
        await atualizarProduto(existenteId, payload);
        atualizados += 1;
      } else {
        await criarProduto({ criado_por: params.userId, ...payload });
        novos += 1;
      }
    } catch (err) {
      erros.push({ linha, motivo: err instanceof Error ? err.message : "Erro desconhecido" });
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
  return {
    registro: data as unknown as ProdutoOrigemSync,
    total: registros.length,
    novos,
    atualizados,
    ignorados,
    erros,
  };
}
