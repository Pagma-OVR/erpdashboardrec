import { supabase } from "@/integrations/supabase/client";

export type Nota = {
  id: string;
  criado_por: string;
  fornecedor: string;
  numero_nota: string | null;
  data_emissao: string;
  motivo_devolucao: string;
  observacoes: string | null;
  arquivo_url: string | null;
  nome_arquivo: string | null;
  data_cadastro: string;
  updated_at: string;
  empresa?: string | null;
  empresa_id?: string | null;
  status?: string | null;
  finalizada_em?: string | null;
  status_devolucao?: import("./notas-devolucao").StatusDevolucao | null;
  emitida_em?: string | null;
  valor_nota?: number | null;
};

/** Tamanho máximo do campo Número da Nota Fiscal em todo o sistema. */
export const NUMERO_NOTA_MAX = 100;
/** Caracteres permitidos: alfanuméricos e - / . espaço. */
export const NUMERO_NOTA_REGEX = /^[A-Za-z0-9\-/.\s]*$/;

export function sanitizeNumeroNota(v: string): string {
  return v.replace(/[^A-Za-z0-9\-/.\s]/g, "").slice(0, NUMERO_NOTA_MAX);
}

/** Normaliza texto para busca (sem acentos, minúsculo, espaços colapsados). */
export function normalizeSearch(v: string | null | undefined): string {
  if (!v) return "";
  return v
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/** Normalização estrita para comparação de identidade. */
export function normalizeStrict(v: string | null | undefined): string {
  if (!v) return "";
  return v
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

/** Busca em qualquer parte do texto em múltiplos campos. */
export function matchesSearch(nota: Nota, termo: string): boolean {
  const t = normalizeSearch(termo);
  if (!t) return true;
  const hay = [
    nota.fornecedor,
    nota.numero_nota,
    nota.motivo_devolucao,
    nota.observacoes,
    nota.nome_arquivo,
  ]
    .map((v) => normalizeSearch(v))
    .join(" \u0001 ");
  return hay.includes(t);
}

/** Localiza notas potencialmente duplicadas (fornecedor + número, ignorando espaços/caixa). */
export async function findDuplicateNotas(params: {
  userId: string;
  fornecedor: string;
  numeroNota: string;
  empresa?: string | null;
  excludeId?: string;
}): Promise<Nota[]> {
  const num = params.numeroNota.trim();
  const forn = params.fornecedor.trim();
  if (!num || !forn) return [];
  const { data, error } = await supabase
    .from("notas_fiscais")
    .select("*")
    .eq("criado_por", params.userId)
    .ilike("numero_nota", num);
  if (error) return [];
  const fornKey = normalizeStrict(forn);
  const empKey = normalizeStrict(params.empresa ?? "");
  return ((data ?? []) as Nota[]).filter((n) => {
    if (params.excludeId && n.id === params.excludeId) return false;
    if (normalizeStrict(n.numero_nota) !== normalizeStrict(num)) return false;
    if (normalizeStrict(n.fornecedor) !== fornKey) return false;
    if (empKey && n.empresa) {
      if (normalizeStrict(n.empresa) !== empKey) return false;
    }
    return true;
  });
}

export const BUCKET = "notas-fiscais";
export const MAX_FILE_SIZE = 20 * 1024 * 1024;
export const ACCEPTED_EXTS = [
  ".pdf",
  ".jpg", ".jpeg", ".jpe", ".jfif",
  ".png", ".gif", ".webp", ".bmp", ".dib",
  ".svg", ".svgz",
  ".tif", ".tiff",
  ".heic", ".heif", ".avif",
  ".ico", ".apng",
];
export const ACCEPTED_INPUT = "application/pdf,image/*";

export function validateFile(file: File): string | null {
  if (file.size > MAX_FILE_SIZE) return "Arquivo excede 20 MB.";
  const okType =
    file.type === "application/pdf" ||
    file.type.startsWith("image/") ||
    ACCEPTED_EXTS.some((e) => file.name.toLowerCase().endsWith(e));
  if (!okType) return "Envie um PDF ou uma imagem em qualquer formato.";
  return null;
}

export function normalizarFornecedor(v: string): string {
  return v.trim().replace(/\s+/g, " ").toLocaleLowerCase("pt-BR");
}

export async function listarFornecedores(): Promise<string[]> {
  const { data, error } = await supabase
    .from("notas_fiscais")
    .select("fornecedor")
    .order("fornecedor", { ascending: true });
  if (error) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const r of data ?? []) {
    const v = (r.fornecedor ?? "").trim();
    const key = normalizarFornecedor(v);
    if (v && !seen.has(key)) {
      seen.add(key);
      out.push(v);
    }
  }
  return out;
}

export async function uploadArquivo(userId: string, file: File): Promise<{ path: string; nome: string }> {
  const ext = file.name.split(".").pop() || "bin";
  const path = `${userId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, {
    cacheControl: "3600",
    upsert: false,
    contentType: file.type,
  });
  if (error) throw error;
  return { path, nome: file.name };
}

export async function removerArquivo(path: string | null | undefined) {
  if (!path) return;
  await supabase.storage.from(BUCKET).remove([path]);
}

export async function getSignedUrl(path: string, expiresIn = 600): Promise<string | null> {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, expiresIn);
  if (error) return null;
  return data.signedUrl;
}

export async function downloadArquivo(path: string, nome: string) {
  const { data, error } = await supabase.storage.from(BUCKET).download(path);
  if (error) throw error;
  const url = URL.createObjectURL(data);
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso.includes("T") ? iso : `${iso}T00:00:00`);
  return d.toLocaleDateString("pt-BR");
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("pt-BR");
}

export function isImagePath(nome: string | null | undefined): boolean {
  if (!nome) return false;
  const n = nome.toLowerCase();
  return n.endsWith(".jpg") || n.endsWith(".jpeg") || n.endsWith(".png");
}
