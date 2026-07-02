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
};

export const BUCKET = "notas-fiscais";
export const MAX_FILE_SIZE = 20 * 1024 * 1024;
export const ACCEPTED_TYPES = ["application/pdf", "image/jpeg", "image/jpg", "image/png"];
export const ACCEPTED_EXTS = [".pdf", ".jpg", ".jpeg", ".png"];

export function validateFile(file: File): string | null {
  if (file.size > MAX_FILE_SIZE) return "Arquivo excede 20 MB.";
  const okType =
    ACCEPTED_TYPES.includes(file.type) ||
    ACCEPTED_EXTS.some((e) => file.name.toLowerCase().endsWith(e));
  if (!okType) return "Apenas PDF, JPG, JPEG ou PNG são aceitos.";
  return null;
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
