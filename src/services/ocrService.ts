import { extrairDadosNota, type NotaExtraida } from "@/lib/ocr.functions";

export type { NotaExtraida };

async function fileToBase64(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

/**
 * Analisa uma nota fiscal (imagem ou PDF) e sugere valores para os campos do formulário.
 * O provedor de IA é encapsulado no server function `extrairDadosNota`, permitindo troca
 * futura (OpenAI, Gemini, Anthropic, etc.) sem alteração dos componentes.
 */
export async function analisarNotaFiscal(
  file: File,
  options?: { signal?: AbortSignal },
): Promise<NotaExtraida> {
  if (options?.signal?.aborted) throw new DOMException("Aborted", "AbortError");

  const mimeType = file.type || (file.name.toLowerCase().endsWith(".pdf") ? "application/pdf" : "image/jpeg");
  const fileBase64 = await fileToBase64(file);

  if (options?.signal?.aborted) throw new DOMException("Aborted", "AbortError");

  const result = await extrairDadosNota({
    data: { fileBase64, mimeType, fileName: file.name },
  });

  if (options?.signal?.aborted) throw new DOMException("Aborted", "AbortError");
  return result;
}
