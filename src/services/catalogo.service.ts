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
  // Paginação — Supabase limita a 1000 linhas por chamada; buscamos tudo em páginas.
  const PAGE = 1000;
  const teto = params?.limit ?? Infinity;
  const acumulado: ProdutoCatalogo[] = [];
  let offset = 0;
  while (offset < teto && offset < 2_000_000) {
    const tamanho = Math.min(PAGE, teto - offset);
    let q = supabase
      .from("produtos_catalogo" as never)
      .select("*")
      .order("descricao")
      .range(offset, offset + tamanho - 1);
    if (params?.categoria) q = q.eq("categoria", params.categoria);
    if (params?.fornecedorId) q = q.eq("fornecedor_id", params.fornecedorId);
    if (params?.ativo != null) q = q.eq("ativo", params.ativo);
    const { data, error } = await q;
    if (error) throw error;
    const pagina = ((data ?? []) as unknown) as ProdutoCatalogo[];
    acumulado.push(...pagina);
    if (pagina.length < tamanho) break;
    offset += pagina.length;
  }
  return acumulado;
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
  | "nome_fornecedor_origem"
  | "shelf_life";

export type MapeamentoColunas = Partial<Record<CampoImportacao, string | null>>;

export type ErroLinha = { linha: number; motivo: string };

export type ResultadoSync = {
  registro: ProdutoOrigemSync;
  total: number;
  novos: number;
  atualizados: number;
  inalterados: number;
  ignorados: number;
  erros: ErroLinha[];
};

export type ConfiancaCampo = {
  campo: CampoImportacao;
  coluna: string | null;
  confianca: number; // 0..1
  motivo: string;
};

/**
 * Sinônimos conhecidos para reconhecimento automático de cabeçalhos.
 * A comparação é feita depois de normalizar (lower, sem acento, sem pontuação).
 */
export const SINONIMOS_CAMPO: Record<CampoImportacao, string[]> = {
  sku: ["sku", "codigo", "codigo produto", "cod produto", "cod. produto", "item", "codigo item", "codigo interno", "ref", "referencia", "seqproduto", "seq produto"],
  descricao: ["descricao", "descricao produto", "produto", "nome", "nome produto", "descricao do produto", "desccompleta", "desc completa", "descricao completa"],
  ean: ["ean", "gtin", "gtin13", "gtin 13", "codigo de barras", "codigo barras", "codigo barra", "cod barras", "barras"],
  dun: ["dun", "dun14", "gtin caixa", "gtin14", "gtin 14", "codigo caixa", "cod caixa", "codigo dun"],
  categoria: ["categoria", "familia", "grupo", "departamento", "secao"],
  unidade: ["unidade", "un", "und", "unid", "unidade medida", "u.m.", "um", "embalagem"],
  codigo_fornecedor_origem: ["codigo fornecedor", "cod fornecedor", "cod. fornecedor", "codigo fabricante", "cnpj", "cnpj fornecedor", "seqfornecedor", "seq fornecedor"],
  nome_fornecedor_origem: ["fornecedor", "nome fornecedor", "razao social", "fabricante", "marca"],
  shelf_life: ["shelf life", "shelflife", "validade", "prazo validade", "vida util"],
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
  shelf_life: "Shelf life",
};

export const CAMPOS_OBRIGATORIOS: CampoImportacao[] = ["descricao"];

function normHeader(s: string): string {
  return normalizeStrict(s ?? "").replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
}

// ============================================================================
// Layouts conhecidos (têm prioridade)
// ============================================================================

type LayoutConhecido = {
  nome: string;
  chaves: string[]; // cabeçalhos normalizados que precisam existir
  mapa: MapeamentoColunas;
};

const LAYOUTS_CONHECIDOS: LayoutConhecido[] = [
  {
    nome: "Padrão ERP (seqproduto)",
    chaves: ["seqproduto", "desccompleta"],
    mapa: {
      sku: "seqproduto",
      descricao: "desccompleta",
      codigo_fornecedor_origem: "seqfornecedor",
      nome_fornecedor_origem: "fornecedor",
      ean: "ean",
      categoria: "categoria",
      unidade: "embalagem",
      shelf_life: "shelflife",
    },
  },
];

function detectarLayoutConhecido(headers: string[]): { layout: LayoutConhecido; mapa: MapeamentoColunas } | null {
  const map = new Map<string, string>();
  for (const h of headers) map.set(normHeader(h), h);
  for (const layout of LAYOUTS_CONHECIDOS) {
    if (layout.chaves.every((k) => map.has(k))) {
      const mapa: MapeamentoColunas = {};
      (Object.entries(layout.mapa) as [CampoImportacao, string | null | undefined][]).forEach(([campo, chave]) => {
        if (!chave) return;
        const real = map.get(normHeader(chave));
        if (real) mapa[campo] = real;
      });
      return { layout, mapa };
    }
  }
  return null;
}

// ============================================================================
// Análise de conteúdo — detecta o tipo real de cada coluna
// ============================================================================

type PerfilColuna = {
  coluna: string;
  amostras: string[];
  numericoRatio: number;
  digitos13: number; // ratio de valores com 13 dígitos (EAN)
  digitos14: number; // ratio de valores com 14 dígitos (DUN)
  textoLongo: number; // ratio de valores com > 15 chars não-numéricos
  textoCurto: number;
  vazioRatio: number;
  unicos: number;
};

function perfilarColunas(headers: string[], rows: Record<string, unknown>[]): Map<string, PerfilColuna> {
  const perfis = new Map<string, PerfilColuna>();
  const amostraTam = Math.min(rows.length, 30);
  for (const col of headers) {
    const amostras: string[] = [];
    let num = 0, d13 = 0, d14 = 0, tLongo = 0, tCurto = 0, vazio = 0;
    const set = new Set<string>();
    for (let i = 0; i < amostraTam; i++) {
      const raw = rows[i]?.[col];
      const s = raw == null ? "" : String(raw).trim();
      amostras.push(s);
      if (s === "") { vazio++; continue; }
      set.add(s);
      const soDig = /^\d+$/.test(s.replace(/[\s.-]/g, ""));
      if (soDig) {
        num++;
        const limpo = s.replace(/[\s.-]/g, "");
        if (limpo.length === 13) d13++;
        else if (limpo.length === 14) d14++;
      } else if (s.length > 15) tLongo++;
      else tCurto++;
    }
    const total = amostraTam || 1;
    perfis.set(col, {
      coluna: col,
      amostras,
      numericoRatio: num / total,
      digitos13: d13 / total,
      digitos14: d14 / total,
      textoLongo: tLongo / total,
      textoCurto: tCurto / total,
      vazioRatio: vazio / total,
      unicos: set.size,
    });
  }
  return perfis;
}

/** Retorna score 0..1 de compatibilidade do conteúdo com o campo. */
function scoreConteudo(campo: CampoImportacao, p: PerfilColuna): number {
  const naoVazio = 1 - p.vazioRatio;
  if (naoVazio < 0.2) return 0.1;
  switch (campo) {
    case "ean":
      return Math.max(p.digitos13 * 1.0, p.numericoRatio * 0.4);
    case "dun":
      return Math.max(p.digitos14 * 1.0, p.numericoRatio * 0.3);
    case "sku":
    case "codigo_fornecedor_origem":
      return p.numericoRatio > 0.5 ? 0.8 : p.textoCurto > 0.5 ? 0.6 : 0.4;
    case "descricao":
      return p.textoLongo > 0.4 ? 0.9 : p.textoCurto > 0.5 ? 0.5 : 0.2;
    case "nome_fornecedor_origem":
    case "categoria":
      return p.textoLongo + p.textoCurto > 0.6 && p.numericoRatio < 0.3 ? 0.7 : 0.3;
    case "unidade":
      return p.textoCurto > 0.6 && p.unicos <= Math.max(5, p.amostras.length / 3) ? 0.8 : 0.3;
    case "shelf_life":
      return p.numericoRatio > 0.5 || p.textoCurto > 0.5 ? 0.5 : 0.2;
  }
}

/**
 * Identifica automaticamente qual cabeçalho da planilha corresponde a cada campo.
 * Combina match de sinônimos (header) + análise de conteúdo.
 */
export function identificarColunas(headers: string[], rows: Record<string, unknown>[] = []): MapeamentoColunas {
  return analisarColunas(headers, rows).reduce<MapeamentoColunas>((acc, c) => {
    acc[c.campo] = c.coluna;
    return acc;
  }, {});
}

/**
 * Análise completa com nível de confiança e priorização de layouts conhecidos.
 */
export function analisarColunas(headers: string[], rows: Record<string, unknown>[] = []): ConfiancaCampo[] {
  const perfis = perfilarColunas(headers, rows);
  const conhecido = detectarLayoutConhecido(headers);
  const usados = new Set<string>();
  const resultado: ConfiancaCampo[] = [];

  const campos = Object.keys(SINONIMOS_CAMPO) as CampoImportacao[];
  for (const campo of campos) {
    // 1) Layout conhecido tem prioridade absoluta
    if (conhecido?.mapa[campo]) {
      const col = conhecido.mapa[campo] as string;
      if (!usados.has(col)) {
        usados.add(col);
        resultado.push({ campo, coluna: col, confianca: 1.0, motivo: `Layout: ${conhecido.layout.nome}` });
        continue;
      }
    }

    const sinos = SINONIMOS_CAMPO[campo].map(normHeader);
    let melhor: { col: string; score: number; motivo: string } | null = null;
    for (const h of headers) {
      if (usados.has(h)) continue;
      const n = normHeader(h);
      const perfil = perfis.get(h);
      const conteudoScore = perfil ? scoreConteudo(campo, perfil) : 0;

      let headerScore = 0;
      let motivo = "";
      if (sinos.includes(n)) { headerScore = 0.9; motivo = "cabeçalho reconhecido"; }
      else if (sinos.some((s) => s && (n.includes(s) || s.includes(n)))) { headerScore = 0.55; motivo = "cabeçalho parcial"; }

      let score = 0;
      let msg = "";
      if (headerScore >= 0.9 && conteudoScore >= 0.4) { score = 0.95; msg = `${motivo} + conteúdo compatível`; }
      else if (headerScore >= 0.9) { score = 0.7; msg = `${motivo}, conteúdo divergente`; }
      else if (headerScore >= 0.5 && conteudoScore >= 0.6) { score = 0.8; msg = `${motivo} + conteúdo compatível`; }
      else if (headerScore >= 0.5) { score = 0.5; msg = motivo; }
      else if (conteudoScore >= 0.8) { score = 0.55; msg = "detectado pelo conteúdo"; }

      if (score > 0 && (!melhor || score > melhor.score)) {
        melhor = { col: h, score, motivo: msg };
      }
    }

    if (melhor) {
      usados.add(melhor.col);
      resultado.push({ campo, coluna: melhor.col, confianca: melhor.score, motivo: melhor.motivo });
    } else {
      resultado.push({ campo, coluna: null, confianca: 0, motivo: "não identificado" });
    }
  }
  return resultado;
}

// ============================================================================
// Layouts salvos pelo usuário (localStorage)
// ============================================================================

export type LayoutSalvo = {
  id: string;
  nome: string;
  assinatura: string; // headers normalizados ordenados
  mapa: MapeamentoColunas;
  identificador: IdentificadorPrincipal;
  criado_em: string;
};

const LS_KEY = "catalogo.layouts.v1";

function assinaturaHeaders(headers: string[]): string {
  return headers.map(normHeader).filter(Boolean).sort().join("|");
}

export function listarLayoutsSalvos(): LayoutSalvo[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(LS_KEY);
    return raw ? (JSON.parse(raw) as LayoutSalvo[]) : [];
  } catch { return []; }
}

export function encontrarLayoutSalvo(headers: string[]): LayoutSalvo | null {
  const assin = assinaturaHeaders(headers);
  return listarLayoutsSalvos().find((l) => l.assinatura === assin) ?? null;
}

export function salvarLayout(params: { nome: string; headers: string[]; mapa: MapeamentoColunas; identificador: IdentificadorPrincipal }): LayoutSalvo {
  const layout: LayoutSalvo = {
    id: crypto.randomUUID(),
    nome: params.nome,
    assinatura: assinaturaHeaders(params.headers),
    mapa: params.mapa,
    identificador: params.identificador,
    criado_em: new Date().toISOString(),
  };
  const atual = listarLayoutsSalvos().filter((l) => l.assinatura !== layout.assinatura);
  atual.unshift(layout);
  window.localStorage.setItem(LS_KEY, JSON.stringify(atual.slice(0, 20)));
  return layout;
}

export function removerLayoutSalvo(id: string) {
  const atual = listarLayoutsSalvos().filter((l) => l.id !== id);
  window.localStorage.setItem(LS_KEY, JSON.stringify(atual));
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
        shelf_life: get(row, "shelf_life"),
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
 * - Pré-carrega produtos existentes em lote (rápido para arquivos grandes).
 * - Suporta progresso incremental e cancelamento via AbortSignal.
 * - Continua em caso de erro numa linha; agrega em `erros`.
 */
export type ProgressoSync = {
  processados: number;
  total: number;
  novos: number;
  atualizados: number;
  inalterados: number;
  ignorados: number;
  erros: number;
};

export async function executarSync(params: {
  userId: string;
  fonte: FonteSync;
  identificadorPrincipal?: IdentificadorPrincipal;
  onProgress?: (p: ProgressoSync) => void;
  signal?: AbortSignal;
}): Promise<ResultadoSync> {
  const principal = params.identificadorPrincipal ?? "sku";
  const registros = await params.fonte.carregar();
  let novos = 0;
  let atualizados = 0;
  let inalterados = 0;
  let ignorados = 0;
  const erros: ErroLinha[] = [];

  type Existente = {
    id: string;
    descricao: string | null;
    sku: string | null;
    ean: string | null;
    dun: string | null;
    categoria: string | null;
    unidade: string | null;
    codigo_fornecedor_origem: string | null;
    nome_fornecedor_origem: string | null;
    fornecedor_id: string | null;
    atributos: Record<string, unknown> | null;
  };

  const CAMPOS_SELECT = "id,descricao,sku,ean,dun,categoria,unidade,codigo_fornecedor_origem,nome_fornecedor_origem,fornecedor_id,atributos";

  // ---- 1) Pré-carrega existentes em lote por SKU/EAN/DUN ----
  const idxSku = new Map<string, Existente>();
  const idxEan = new Map<string, Existente>();
  const idxDun = new Map<string, Existente>();

  const coletar = (campo: "sku" | "ean" | "dun") =>
    Array.from(new Set(registros.map((r) => r[campo]).filter((v): v is string => !!v && String(v).length > 0)));

  const preload = async (campo: "sku" | "ean" | "dun", idx: Map<string, Existente>) => {
    const valores = coletar(campo);
    const CHUNK = 500;
    for (let i = 0; i < valores.length; i += CHUNK) {
      if (params.signal?.aborted) throw new DOMException("Cancelado", "AbortError");
      const parte = valores.slice(i, i + CHUNK);
      // Pagina resultados dentro do .in() para não bater no limite padrão de 1000 linhas.
      let offset = 0;
      const PAGE = 1000;
      // Salvaguarda: nunca mais que CHUNK linhas por consulta razoavelmente.
      // Ainda assim iteramos caso haja duplicatas por criado_por.
      // eslint-disable-next-line no-constant-condition
      while (true) {
        const { data, error } = await supabase
          .from("produtos_catalogo" as never)
          .select(CAMPOS_SELECT)
          .in(campo, parte)
          .range(offset, offset + PAGE - 1);
        if (error) throw error;
        const rows = (data ?? []) as unknown as Existente[];
        for (const row of rows) {
          const v = row[campo];
          if (v) idx.set(String(v), row);
        }
        if (rows.length < PAGE) break;
        offset += rows.length;
      }
    }
  };

  await preload("sku", idxSku);
  await preload("ean", idxEan);
  await preload("dun", idxDun);

  // ---- 2) Cache de conciliação de fornecedor ----
  const cacheFornecedor = new Map<string, string | null>();
  const conciliarComCache = async (nomeOrigem?: string | null, codigoOrigem?: string | null) => {
    const key = `${(codigoOrigem ?? "").trim().toLowerCase()}|${(nomeOrigem ?? "").trim().toLowerCase()}`;
    if (cacheFornecedor.has(key)) return { fornecedor_id: cacheFornecedor.get(key) ?? null };
    const { fornecedor_id } = await conciliarFornecedor({ nomeOrigem, codigoOrigem });
    cacheFornecedor.set(key, fornecedor_id);
    return { fornecedor_id };
  };

  const mesmoValor = (a: unknown, b: unknown) => {
    const na = a == null || a === "" ? null : a;
    const nb = b == null || b === "" ? null : b;
    if (na === null && nb === null) return true;
    return String(na) === String(nb);
  };

  const total = registros.length;
  const emit = () => {
    params.onProgress?.({
      processados: novos + atualizados + inalterados + ignorados + erros.length,
      total,
      novos,
      atualizados,
      inalterados,
      ignorados,
      erros: erros.length,
    });
  };
  emit();

  // Buffer de inserções para envio em lote — evita 1 request por linha em bases grandes.
  type NovoPayload = {
    criado_por: string;
    descricao: string;
    sku: string | null;
    ean: string | null;
    dun: string | null;
    categoria: string | null;
    unidade: string | null;
    codigo_fornecedor_origem: string | null;
    nome_fornecedor_origem: string | null;
    fornecedor_id: string | null;
    atributos: Record<string, unknown>;
  };
  const bufferNovos: { linha: number; payload: NovoPayload }[] = [];
  const LOTE_INSERT = 500;

  const flushNovos = async () => {
    if (bufferNovos.length === 0) return;
    const lote = bufferNovos.splice(0, bufferNovos.length);
    try {
      const { data, error } = await supabase
        .from("produtos_catalogo" as never)
        .insert(lote.map((x) => x.payload) as never)
        .select(CAMPOS_SELECT);
      if (error) throw error;
      const criados = ((data ?? []) as unknown) as Existente[];
      for (const criado of criados) {
        if (criado.sku) idxSku.set(String(criado.sku), criado);
        if (criado.ean) idxEan.set(String(criado.ean), criado);
        if (criado.dun) idxDun.set(String(criado.dun), criado);
      }
      novos += criados.length;
      const faltantes = lote.length - criados.length;
      if (faltantes > 0) {
        // Insert parcialmente descartado; contabilizamos como erro nas primeiras linhas do lote.
        for (let k = 0; k < faltantes; k++) {
          erros.push({ linha: lote[k].linha, motivo: "Registro rejeitado pelo banco" });
        }
      }
    } catch (err) {
      // Fallback: tenta inserir uma-a-uma para isolar as linhas problemáticas.
      const motivoLote = err instanceof Error ? err.message : "Erro desconhecido no lote";
      for (const item of lote) {
        try {
          const criado = await criarProduto(item.payload);
          novos += 1;
          const asExist: Existente = {
            id: criado.id,
            descricao: criado.descricao,
            sku: criado.sku,
            ean: criado.ean,
            dun: criado.dun,
            categoria: criado.categoria,
            unidade: criado.unidade,
            codigo_fornecedor_origem: criado.codigo_fornecedor_origem,
            nome_fornecedor_origem: criado.nome_fornecedor_origem,
            fornecedor_id: criado.fornecedor_id,
            atributos: criado.atributos,
          };
          if (criado.sku) idxSku.set(criado.sku, asExist);
          if (criado.ean) idxEan.set(criado.ean, asExist);
          if (criado.dun) idxDun.set(criado.dun, asExist);
        } catch (e) {
          erros.push({
            linha: item.linha,
            motivo: e instanceof Error ? e.message : motivoLote,
          });
        }
      }
    }
    emit();
  };

  for (let i = 0; i < registros.length; i++) {
    if (params.signal?.aborted) {
      await flushNovos();
      throw new DOMException("Cancelado", "AbortError");
    }
    const r = registros[i];
    const linha = i + 2;
    try {
      if (!r.descricao || !r.descricao.trim()) {
        ignorados += 1;
        continue;
      }

      const { fornecedor_id } = await conciliarComCache(r.nome_fornecedor_origem, r.codigo_fornecedor_origem);

      let existente: Existente | null = null;
      const ordem = ([principal, "sku", "ean", "dun"] as const).filter(
        (c, idx, arr) => arr.indexOf(c) === idx,
      );
      for (const campo of ordem) {
        const v = r[campo];
        if (!v) continue;
        const idx = campo === "sku" ? idxSku : campo === "ean" ? idxEan : idxDun;
        existente = idx.get(String(v)) ?? null;
        if (existente) break;
      }

      const atributosNovo: Record<string, unknown> = { ...(existente?.atributos ?? {}) };
      if (r.shelf_life != null) atributosNovo.shelf_life = r.shelf_life;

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
        atributos: atributosNovo,
      };

      if (existente) {
        const camposComparar: (keyof typeof payload)[] = [
          "descricao", "sku", "ean", "dun", "categoria", "unidade",
          "codigo_fornecedor_origem", "nome_fornecedor_origem", "fornecedor_id",
        ];
        const mudou =
          camposComparar.some((c) => !mesmoValor(payload[c], (existente as unknown as Record<string, unknown>)[c])) ||
          JSON.stringify(existente.atributos ?? {}) !== JSON.stringify(atributosNovo);
        if (!mudou) {
          inalterados += 1;
        } else {
          // Flush pendentes antes para manter idx atualizado (evita duplicar novos).
          await flushNovos();
          await atualizarProduto(existente.id, payload);
          atualizados += 1;
        }
      } else {
        // Se um registro anterior neste mesmo lote já tem o mesmo SKU/EAN/DUN,
        // atualizamos o idx de forma otimista para deduplicar dentro do arquivo.
        const chave = payload.sku || payload.ean || payload.dun;
        if (chave) {
          const jaBuffer =
            (payload.sku && idxSku.get(payload.sku)) ||
            (payload.ean && idxEan.get(payload.ean)) ||
            (payload.dun && idxDun.get(payload.dun));
          if (jaBuffer) {
            inalterados += 1;
            continue;
          }
        }
        bufferNovos.push({ linha, payload: { criado_por: params.userId, ...payload } });
        // Reserva placeholder no índice para deduplicar linhas seguintes do mesmo arquivo.
        const placeholder: Existente = {
          id: "__pending__",
          descricao: payload.descricao,
          sku: payload.sku,
          ean: payload.ean,
          dun: payload.dun,
          categoria: payload.categoria,
          unidade: payload.unidade,
          codigo_fornecedor_origem: payload.codigo_fornecedor_origem,
          nome_fornecedor_origem: payload.nome_fornecedor_origem,
          fornecedor_id: payload.fornecedor_id,
          atributos: payload.atributos,
        };
        if (payload.sku) idxSku.set(payload.sku, placeholder);
        if (payload.ean) idxEan.set(payload.ean, placeholder);
        if (payload.dun) idxDun.set(payload.dun, placeholder);

        if (bufferNovos.length >= LOTE_INSERT) {
          await flushNovos();
        }
      }
    } catch (err) {
      erros.push({ linha, motivo: err instanceof Error ? err.message : "Erro desconhecido" });
    }
    if (i % 100 === 0 || i === registros.length - 1) emit();
  }

  // Flush final de qualquer resíduo no buffer.
  await flushNovos();
  emit();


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
    inalterados,
    ignorados,
    erros,
  };
}

