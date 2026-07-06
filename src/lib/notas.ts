import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

export type NotaStatus = Database["public"]["Enums"]["nota_status"];
export type NotaPrioridade = Database["public"]["Enums"]["nota_prioridade"];

export type Nota = Database["public"]["Tables"]["notas_fiscais"]["Row"];
export type Fornecedor = Database["public"]["Tables"]["fornecedores"]["Row"];
export type NotaHistorico = Database["public"]["Tables"]["nota_historico"]["Row"];
export type NotaComentario = Database["public"]["Tables"]["nota_comentarios"]["Row"];
export type NotaAnexo = Database["public"]["Tables"]["nota_anexos"]["Row"];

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

export const STATUS_OPTIONS: { value: NotaStatus; label: string; color: string; dot: string }[] = [
  { value: "cadastrada",          label: "Cadastrada",           color: "bg-slate-100 text-slate-700 border-slate-200",    dot: "bg-slate-400" },
  { value: "em_conferencia",      label: "Em Conferência",       color: "bg-amber-100 text-amber-800 border-amber-200",    dot: "bg-amber-500" },
  { value: "em_analise",          label: "Em Análise",           color: "bg-blue-100 text-blue-800 border-blue-200",       dot: "bg-blue-500" },
  { value: "enviada_fornecedor",  label: "Enviada ao Fornecedor",color: "bg-indigo-100 text-indigo-800 border-indigo-200", dot: "bg-indigo-500" },
  { value: "aguardando_retorno",  label: "Aguardando Retorno",   color: "bg-purple-100 text-purple-800 border-purple-200", dot: "bg-purple-500" },
  { value: "finalizada",          label: "Finalizada",           color: "bg-emerald-100 text-emerald-800 border-emerald-200", dot: "bg-emerald-500" },
  { value: "cancelada",           label: "Cancelada",            color: "bg-rose-100 text-rose-700 border-rose-200",       dot: "bg-rose-500" },
];

export const PRIORIDADE_OPTIONS: { value: NotaPrioridade; label: string; color: string }[] = [
  { value: "baixa",   label: "Baixa",   color: "bg-slate-100 text-slate-700 border-slate-200" },
  { value: "media",   label: "Média",   color: "bg-blue-100 text-blue-800 border-blue-200" },
  { value: "alta",    label: "Alta",    color: "bg-amber-100 text-amber-800 border-amber-200" },
  { value: "urgente", label: "Urgente", color: "bg-rose-100 text-rose-700 border-rose-200" },
];

export function statusInfo(s: NotaStatus | null | undefined) {
  return STATUS_OPTIONS.find((o) => o.value === s) ?? STATUS_OPTIONS[0];
}
export function prioridadeInfo(p: NotaPrioridade | null | undefined) {
  return PRIORIDADE_OPTIONS.find((o) => o.value === p) ?? PRIORIDADE_OPTIONS[1];
}

export const MOTIVOS_PADRAO = [
  "Produto avariado",
  "Divergência de quantidade",
  "Divergência de preço",
  "Produto vencido",
  "Erro no pedido",
  "Qualidade inadequada",
  "Devolução comercial",
];

export const CATEGORIAS_PADRAO = [
  "Qualidade",
  "Comercial",
  "Fiscal",
  "Logística",
  "Recebimento",
];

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

export async function listarFornecedoresNomes(): Promise<string[]> {
  const [notas, forn] = await Promise.all([
    supabase.from("notas_fiscais").select("fornecedor"),
    supabase.from("fornecedores").select("nome").eq("ativo", true),
  ]);
  const seen = new Set<string>();
  const out: string[] = [];
  const add = (v: string | null | undefined) => {
    const t = (v ?? "").trim();
    if (!t) return;
    const k = normalizarFornecedor(t);
    if (seen.has(k)) return;
    seen.add(k);
    out.push(t);
  };
  (forn.data ?? []).forEach((r) => add(r.nome));
  (notas.data ?? []).forEach((r) => add(r.fornecedor));
  return out.sort((a, b) => a.localeCompare(b, "pt-BR"));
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

export function formatMoney(v: number | null | undefined): string {
  if (v == null) return "—";
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function isImagePath(nome: string | null | undefined): boolean {
  if (!nome) return false;
  const n = nome.toLowerCase();
  return /\.(jpe?g|jpe|jfif|png|gif|webp|bmp|svg|tiff?|heic|heif|avif|ico|apng)$/i.test(n);
}

export function diasEntre(a: string | null | undefined, b: string | null | undefined): number | null {
  if (!a || !b) return null;
  const da = new Date(a).getTime();
  const db = new Date(b).getTime();
  return Math.max(0, Math.round((db - da) / 86_400_000));
}
