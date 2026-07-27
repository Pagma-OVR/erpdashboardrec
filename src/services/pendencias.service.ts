import * as XLSX from "xlsx";
import { supabase } from "@/integrations/supabase/client";
import type { Tables, TablesInsert } from "@/integrations/supabase/types";

export type NotaPendencia = Tables<"notas_pendencias">;

export type NotaImportada = {
  numero_nota: string;
  serie?: string | null;
  fornecedor: string;
  cnpj_fornecedor?: string | null;
  valor_nota?: number | null;
  data_emissao?: string | null;
  status_origem?: string | null;
  dados_extras?: Record<string, unknown>;
};

/** Normaliza o status vindo do Consinco/TOTVS. */
export function normalizeStatusOrigem(v: unknown): string | null {
  const s = String(v ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
  if (!s) return null;
  if (/(cancel)/.test(s)) return "cancelada";
  if (/(autoriz|aprov|liber|efetiv|conclu)/.test(s)) return "autorizada";
  if (/(denegad|rejeit)/.test(s)) return "denegada";
  if (/(inutil)/.test(s)) return "inutilizada";
  if (/(pend|process|aguard)/.test(s)) return "pendente";
  return s.slice(0, 40);
}


// -----------------------------------------------------------------------
// Normalização / parsing
// -----------------------------------------------------------------------

const strip = (v: unknown) =>
  String(v ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

const onlyDigits = (v: unknown) => String(v ?? "").replace(/\D+/g, "");

export function normalizeNumeroNota(v: unknown): string {
  const s = String(v ?? "").trim();
  // Remove zeros à esquerda mas preserva string quando não numérico
  const digits = onlyDigits(s);
  return digits ? String(Number(digits)) : s.toLowerCase();
}

export function chaveDedup(n: Pick<NotaImportada, "numero_nota" | "cnpj_fornecedor" | "fornecedor">) {
  const num = normalizeNumeroNota(n.numero_nota);
  const cnpj = onlyDigits(n.cnpj_fornecedor);
  const forn = strip(n.fornecedor);
  return `${num}|${cnpj || forn}`;
}

// -----------------------------------------------------------------------
// Parser de colagem (CSV / TSV / texto tabular)
// -----------------------------------------------------------------------

const SINONIMOS: Record<keyof NotaImportada, string[]> = {
  numero_nota: ["numero", "numero nota", "nota", "nf", "nfe", "numero nf", "num nota", "no nota", "n nota", "num doc", "numero documento", "documento"],
  serie: ["serie", "série", "ser"],
  fornecedor: ["fornecedor", "razao social", "razão social", "nome fornecedor", "fabricante", "emitente", "nome emitente"],
  cnpj_fornecedor: ["cnpj", "cnpj fornecedor", "cnpj emitente", "cnpj/cpf", "cnpj cpf"],
  valor_nota: ["valor", "valor nota", "valor total", "total nota", "vlr", "vlr total", "vl total", "valor liquido", "valor bruto"],
  data_emissao: ["emissao", "emissão", "data emissao", "data emissão", "dt emissao", "dt emissão", "data"],
  status_origem: ["status", "situacao", "situação", "sit", "status nfe", "situacao nfe", "situação nfe", "status nota"],
  dados_extras: [],
};

function detectDelimiter(line: string): string {
  if (line.includes("\t")) return "\t";
  if (line.includes(";")) return ";";
  if (line.includes(",")) return ",";
  return /\s{2,}/.test(line) ? "  " : ",";
}

export function parseColagem(texto: string): { linhas: Record<string, string>[]; mapa: Partial<Record<keyof NotaImportada, string>> } {
  const linhas = texto.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (linhas.length === 0) return { linhas: [], mapa: {} };
  const delim = detectDelimiter(linhas[0]);
  const split = (l: string) =>
    delim === "  " ? l.split(/\s{2,}/) : l.split(delim);
  const cabecalhos = split(linhas[0]).map((c) => c.trim());
  const registros = linhas.slice(1).map((l) => {
    const parts = split(l);
    const obj: Record<string, string> = {};
    cabecalhos.forEach((h, i) => (obj[h] = (parts[i] ?? "").trim()));
    return obj;
  });
  const mapa = mapearColunas(cabecalhos);
  return { linhas: registros, mapa };
}

export function mapearColunas(cabecalhos: string[]): Partial<Record<keyof NotaImportada, string>> {
  const mapa: Partial<Record<keyof NotaImportada, string>> = {};
  const normalizados = cabecalhos.map((c) => strip(c));
  (Object.keys(SINONIMOS) as (keyof NotaImportada)[]).forEach((campo) => {
    const sins = SINONIMOS[campo];
    for (const s of sins) {
      const idx = normalizados.findIndex((c) => c === s || c.includes(s));
      if (idx >= 0) {
        mapa[campo] = cabecalhos[idx];
        return;
      }
    }
  });
  return mapa;
}

export function converterParaImportadas(
  linhas: Record<string, unknown>[],
  mapa: Partial<Record<keyof NotaImportada, string>>,
): NotaImportada[] {
  const out: NotaImportada[] = [];
  for (const linha of linhas) {
    const numero = mapa.numero_nota ? String(linha[mapa.numero_nota] ?? "").trim() : "";
    const fornecedor = mapa.fornecedor ? String(linha[mapa.fornecedor] ?? "").trim() : "";
    if (!numero || !fornecedor) continue;
    const valor = mapa.valor_nota ? parseValor(linha[mapa.valor_nota]) : null;
    const data = mapa.data_emissao ? parseData(linha[mapa.data_emissao]) : null;
    const extras: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(linha)) {
      if (Object.values(mapa).includes(k)) continue;
      if (v) extras[k] = v;
    }
    out.push({
      numero_nota: numero,
      serie: mapa.serie ? String(linha[mapa.serie] ?? "").trim() || null : null,
      fornecedor,
      cnpj_fornecedor: mapa.cnpj_fornecedor ? onlyDigits(linha[mapa.cnpj_fornecedor]) || null : null,
      valor_nota: valor,
      data_emissao: data,
      status_origem: mapa.status_origem ? normalizeStatusOrigem(linha[mapa.status_origem]) : null,
      dados_extras: extras,
    });
  }
  return out;
}

function parseValor(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  const s = String(v ?? "").trim();
  if (!s) return null;
  const limpo = s.replace(/[^\d,.-]/g, "");
  const normalizado = limpo.includes(",")
    ? limpo.replace(/\./g, "").replace(",", ".")
    : limpo;
  const n = Number(normalizado);
  return Number.isFinite(n) ? n : null;
}

function dateToIso(d: Date): string | null {
  if (Number.isNaN(d.getTime())) return null;
  const y = String(d.getFullYear());
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function parseData(v: unknown): string | null {
  if (!v) return null;
  if (v instanceof Date) return dateToIso(v);
  if (typeof v === "number") {
    const parsed = XLSX.SSF.parse_date_code(v);
    if (!parsed) return null;
    return `${parsed.y}-${String(parsed.m).padStart(2, "0")}-${String(parsed.d).padStart(2, "0")}`;
  }
  const s = String(v).trim();
  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
  const slash = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})/);
  if (slash) {
    const a = Number(slash[1]);
    const b = Number(slash[2]);
    const y = slash[3].length === 2 ? `20${slash[3]}` : slash[3];
    const dia = a > 12 ? a : b > 12 ? b : a;
    const mes = a > 12 ? b : b > 12 ? a : b;
    if (mes < 1 || mes > 12 || dia < 1 || dia > 31) return null;
    return `${y}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
  }
  return null;
}

// -----------------------------------------------------------------------
// Validação contra notas cadastradas
// -----------------------------------------------------------------------

export type RelatorioValidacao = {
  total: number;
  encontradas: number;
  naoCadastradas: NotaImportada[];
  pendenciasCriadas: number;
  pendenciasExistentes: number;
  canceladasIgnoradas: number;
};

export async function validarECriarPendencias(
  notas: NotaImportada[],
  criadoPor: string,
): Promise<RelatorioValidacao> {
  const total = notas.length;
  if (total === 0)
    return { total: 0, encontradas: 0, naoCadastradas: [], pendenciasCriadas: 0, pendenciasExistentes: 0, canceladasIgnoradas: 0 };

  // Notas canceladas na origem não geram pendência
  const ativas: NotaImportada[] = [];
  let canceladasIgnoradas = 0;
  for (const n of notas) {
    if (n.status_origem === "cancelada" || n.status_origem === "denegada" || n.status_origem === "inutilizada") {
      canceladasIgnoradas++;
      continue;
    }
    ativas.push(n);
  }

  // Busca todas notas do usuário (número normalizado) — paginação
  const existentes = new Set<string>();
  const size = 1000;
  let from = 0;
  for (;;) {
    const { data, error } = await supabase
      .from("notas_fiscais")
      .select("numero_nota, fornecedor")
      .eq("criado_por", criadoPor)
      .range(from, from + size - 1);
    if (error) throw error;
    (data ?? []).forEach((n) => {
      if (n.numero_nota) existentes.add(normalizeNumeroNota(n.numero_nota));
    });
    if (!data || data.length < size) break;
    from += size;
  }

  const naoCadastradas: NotaImportada[] = [];
  for (const n of ativas) {
    if (existentes.has(normalizeNumeroNota(n.numero_nota))) continue;
    naoCadastradas.push(n);
  }

  const encontradas = ativas.length - naoCadastradas.length;

  if (naoCadastradas.length === 0)
    return { total, encontradas, naoCadastradas: [], pendenciasCriadas: 0, pendenciasExistentes: 0, canceladasIgnoradas };

  // Busca chaves já existentes de pendencias (em blocos p/ evitar URL grande)
  const chaves = naoCadastradas.map((n) => chaveDedup(n));
  const chavesExist = new Set<string>();
  const IN_CHUNK = 200;
  for (let i = 0; i < chaves.length; i += IN_CHUNK) {
    const bloco = chaves.slice(i, i + IN_CHUNK);
    const { data: existPend, error: errPend } = await supabase
      .from("notas_pendencias")
      .select("chave_dedup")
      .eq("criado_por", criadoPor)
      .in("chave_dedup", bloco);
    if (errPend) throw new Error(`Falha ao consultar pendências existentes: ${errPend.message}`);
    (existPend ?? []).forEach((p) => chavesExist.add(p.chave_dedup));
  }

  const novos: TablesInsert<"notas_pendencias">[] = [];
  let existentesCount = 0;
  for (const n of naoCadastradas) {
    const k = chaveDedup(n);
    if (chavesExist.has(k)) {
      existentesCount++;
      continue;
    }
    novos.push({
      criado_por: criadoPor,
      numero_nota: n.numero_nota,
      serie: n.serie ?? null,
      fornecedor: n.fornecedor,
      cnpj_fornecedor: n.cnpj_fornecedor ?? null,
      valor_nota: n.valor_nota ?? null,
      data_emissao: n.data_emissao ?? null,
      status_origem: n.status_origem ?? null,
      dados_extras: (n.dados_extras ?? {}) as never,
      chave_dedup: k,
    });
    chavesExist.add(k);
  }

  let inseridos = 0;
  if (novos.length > 0) {
    const CHUNK = 300;
    for (let i = 0; i < novos.length; i += CHUNK) {
      const bloco = novos.slice(i, i + CHUNK);
      const { data, error } = await supabase
        .from("notas_pendencias")
        .upsert(bloco, { onConflict: "criado_por,chave_dedup", ignoreDuplicates: true })
        .select("id");
      if (error) throw new Error(`Falha ao gravar pendências: ${error.message}`);
      inseridos += data?.length ?? 0;
    }
  }

  return {
    total,
    encontradas,
    naoCadastradas,
    pendenciasCriadas: inseridos,
    pendenciasExistentes: existentesCount + (novos.length - inseridos),
    canceladasIgnoradas,
  };
}

// -----------------------------------------------------------------------
// Listagem / ações
// -----------------------------------------------------------------------

export async function listarPendencias(): Promise<NotaPendencia[]> {
  const { data, error } = await supabase
    .from("notas_pendencias")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as NotaPendencia[];
}

/** Verifica notas cadastradas e resolve pendências correspondentes automaticamente. */
export async function autoResolverPendencias(criadoPor: string): Promise<number> {
  const { data: pend } = await supabase
    .from("notas_pendencias")
    .select("*")
    .eq("criado_por", criadoPor)
    .eq("status", "pendente");
  if (!pend || pend.length === 0) return 0;

  // Busca todos numeros de nota do usuario
  const mapa = new Map<string, string>();
  const size = 1000;
  let from = 0;
  for (;;) {
    const { data, error } = await supabase
      .from("notas_fiscais")
      .select("id, numero_nota")
      .eq("criado_por", criadoPor)
      .range(from, from + size - 1);
    if (error) throw error;
    (data ?? []).forEach((n) => {
      if (n.numero_nota) mapa.set(normalizeNumeroNota(n.numero_nota), n.id);
    });
    if (!data || data.length < size) break;
    from += size;
  }

  let count = 0;
  for (const p of pend) {
    const notaId = mapa.get(normalizeNumeroNota(p.numero_nota));
    if (!notaId) continue;
    const { error } = await supabase
      .from("notas_pendencias")
      .update({
        status: "resolvida",
        resolvida_em: new Date().toISOString(),
        resolvida_nota_id: notaId,
      })
      .eq("id", p.id);
    if (!error) count++;
  }
  return count;
}

export async function justificarPendencia(id: string, motivo: string) {
  const { error } = await supabase
    .from("notas_pendencias")
    .update({
      status: "justificada",
      motivo_justificativa: motivo,
      resolvida_em: new Date().toISOString(),
    })
    .eq("id", id);
  if (error) throw error;
}

export async function reabrirPendencia(id: string) {
  const { error } = await supabase
    .from("notas_pendencias")
    .update({
      status: "pendente",
      motivo_justificativa: null,
      resolvida_em: null,
      resolvida_nota_id: null,
    })
    .eq("id", id);
  if (error) throw error;
}

export async function excluirPendencia(id: string) {
  const { error } = await supabase.from("notas_pendencias").delete().eq("id", id);
  if (error) throw error;
}

// -----------------------------------------------------------------------
// Parser inteligente de XLSX (Consinco/TOTVS)
// - Detecta a linha de cabeçalho mesmo quando há títulos/metadados no topo
// - Ignora linhas totalmente vazias
// - Preserva colunas duplicadas gerando sufixos únicos
// -----------------------------------------------------------------------

const CABECALHOS_ESPERADOS = [
  "numero", "nota", "nf", "nfe", "documento",
  "fornecedor", "emitente", "razao social", "cnpj",
  "valor", "total",
  "emissao", "emissão", "data",
  "status", "situacao", "situação",
  "serie", "série",
];

/** Retorna true se a linha se parece com uma linha de cabeçalhos. */
function pareceCabecalho(row: unknown[]): boolean {
  const celulas = row
    .map((c) => strip(c))
    .filter((c) => c.length > 0 && c.length < 60);
  if (celulas.length < 2) return false;
  let matches = 0;
  for (const c of celulas) {
    if (CABECALHOS_ESPERADOS.some((h) => c === h || c.includes(h))) matches++;
  }
  return matches >= 2;
}

/** Gera cabeçalhos únicos (evita colisão de colunas com mesmo nome). */
function normalizarCabecalhos(raw: unknown[]): string[] {
  const usados = new Map<string, number>();
  return raw.map((v, i) => {
    let base = String(v ?? "").replace(/\s+/g, " ").trim();
    if (!base) base = `Coluna ${i + 1}`;
    const n = (usados.get(base) ?? 0) + 1;
    usados.set(base, n);
    return n === 1 ? base : `${base} (${n})`;
  });
}

export type PlanilhaParseada = {
  cabecalhos: string[];
  linhas: Record<string, unknown>[];
  linhaCabecalho: number; // índice (0-based) da linha detectada
  abaUsada: string;
};

/**
 * Lê um arquivo .xlsx/.xls e devolve as linhas já com cabeçalhos,
 * detectando automaticamente a linha de cabeçalho mesmo quando o
 * relatório do Consinco tem título/metadados no topo.
 */
export async function lerPlanilhaInteligente(file: File): Promise<PlanilhaParseada> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: "array", cellDates: true, cellNF: false, cellText: true });

  // Escolhe a aba com mais linhas preenchidas (ignora abas vazias/summary)
  let melhorAba = wb.SheetNames[0];
  let melhorLinhas = 0;
  const abas: Record<string, unknown[][]> = {};
  for (const nome of wb.SheetNames) {
    const sh = wb.Sheets[nome];
    if (!sh) continue;
    const arr = XLSX.utils.sheet_to_json<unknown[]>(sh, {
      header: 1,
      defval: "",
      blankrows: false,
      raw: true,
    });
    abas[nome] = arr;
    if (arr.length > melhorLinhas) {
      melhorLinhas = arr.length;
      melhorAba = nome;
    }
  }

  const arr = abas[melhorAba] ?? [];
  if (arr.length === 0) throw new Error("Planilha vazia.");

  // Procura a linha de cabeçalho nas primeiras 20 linhas
  let idxCab = -1;
  const limite = Math.min(arr.length, 20);
  for (let i = 0; i < limite; i++) {
    if (pareceCabecalho(arr[i])) {
      idxCab = i;
      break;
    }
  }
  // Fallback: primeira linha não vazia
  if (idxCab === -1) {
    idxCab = arr.findIndex((r) => r.some((c) => String(c ?? "").trim() !== ""));
    if (idxCab === -1) idxCab = 0;
  }

  const cabecalhos = normalizarCabecalhos(arr[idxCab]);
  const linhas: Record<string, unknown>[] = [];
  for (let i = idxCab + 1; i < arr.length; i++) {
    const row = arr[i];
    // Ignora linhas totalmente vazias
    if (!row || row.every((c) => String(c ?? "").trim() === "")) continue;
    const obj: Record<string, unknown> = {};
    cabecalhos.forEach((h, j) => {
      const raw = row[j];
      obj[h] = typeof raw === "string" ? raw.trim() : raw;
    });
    linhas.push(obj);
  }

  return { cabecalhos, linhas, linhaCabecalho: idxCab, abaUsada: melhorAba };
}
