import { supabase } from "@/integrations/supabase/client";

export const BUCKET_NOTAS = "notas-fiscais";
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

export function validarArquivo(file: File): string | null {
  if (file.size > MAX_FILE_SIZE) return "Arquivo excede 20 MB.";
  const ok =
    file.type === "application/pdf" ||
    file.type.startsWith("image/") ||
    ACCEPTED_EXTS.some((e) => file.name.toLowerCase().endsWith(e));
  if (!ok) return "Envie um PDF ou uma imagem em qualquer formato.";
  return null;
}

export async function upload(
  bucket: string,
  userId: string,
  file: File,
): Promise<{ path: string; nome: string }> {
  const ext = file.name.split(".").pop() || "bin";
  const path = `${userId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from(bucket).upload(path, file, {
    cacheControl: "3600",
    upsert: false,
    contentType: file.type,
  });
  if (error) throw error;
  return { path, nome: file.name };
}

export async function remover(bucket: string, path: string | null | undefined) {
  if (!path) return;
  await supabase.storage.from(bucket).remove([path]);
}

export async function urlAssinada(
  bucket: string,
  path: string,
  expiresIn = 600,
): Promise<string | null> {
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, expiresIn);
  if (error) return null;
  return data.signedUrl;
}

export async function baixar(bucket: string, path: string, nome: string) {
  const { data, error } = await supabase.storage.from(bucket).download(path);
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
