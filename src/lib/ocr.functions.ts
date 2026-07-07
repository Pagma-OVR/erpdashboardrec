import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { generateText, NoObjectGeneratedError, Output } from "ai";
import { z } from "zod";
import { createLovableAiGatewayProvider } from "./ai-gateway.server";

const InputSchema = z.object({
  fileBase64: z.string().min(1),
  mimeType: z.string().min(1),
  fileName: z.string().min(1),
});

const ExtractionSchema = z.object({
  fornecedor: z.string().nullable(),
  numero_nota: z.string().nullable(),
  data_emissao: z.string().nullable(),
});

export type NotaExtraida = z.infer<typeof ExtractionSchema>;

const SYSTEM_PROMPT = `Você analisa notas fiscais brasileiras (imagem ou PDF) e extrai apenas o que estiver claramente legível.
Campos:
- fornecedor: razão social ou nome do emitente/remetente da nota (quem emitiu).
- numero_nota: número da nota fiscal (apenas dígitos, sem série).
- data_emissao: data de emissão no formato ISO YYYY-MM-DD.
Regras:
- Nunca invente informações. Se um campo não for legível ou você tiver dúvida, retorne null.
- Não inclua CNPJ, endereço ou outros textos no campo fornecedor.`;

export const extrairDadosNota = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => InputSchema.parse(input))
  .handler(async ({ data }): Promise<NotaExtraida> => {
    const key = process.env.LOVABLE_API_KEY;
    if (!key) throw new Error("Missing LOVABLE_API_KEY");

    const gateway = createLovableAiGatewayProvider(key);
    const model = gateway("google/gemini-2.5-flash");

    const isPdf = data.mimeType === "application/pdf";
    const dataUrl = `data:${data.mimeType};base64,${data.fileBase64}`;

    const contentPart = isPdf
      ? {
          type: "file" as const,
          file: { filename: data.fileName, file_data: dataUrl },
        }
      : {
          type: "image_url" as const,
          image_url: { url: dataUrl },
        };

    try {
      const { output } = await generateText({
        model,
        system: SYSTEM_PROMPT,
        messages: [
          {
            role: "user",
            content: [
              {
                type: "text",
                text: "Extraia fornecedor, número da nota e data de emissão desta nota fiscal. Retorne null para qualquer campo que não estiver claramente legível.",
              },
              // AI SDK message file/image parts have their own types; the OpenAI-compatible
              // provider forwards these blocks to the gateway as-is.
              contentPart as never,
            ],
          },
        ],
        output: Output.object({ schema: ExtractionSchema }),
      });
      return {
        fornecedor: normalize(output.fornecedor),
        numero_nota: normalize(output.numero_nota),
        data_emissao: normalizeDate(output.data_emissao),
      };
    } catch (error) {
      if (NoObjectGeneratedError.isInstance(error)) {
        return { fornecedor: null, numero_nota: null, data_emissao: null };
      }
      throw error;
    }
  });

function normalize(v: string | null | undefined): string | null {
  if (!v) return null;
  const t = v.trim().replace(/\s+/g, " ");
  return t.length ? t : null;
}

function normalizeDate(v: string | null | undefined): string | null {
  if (!v) return null;
  const t = v.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return t;
  // Try DD/MM/YYYY
  const m = t.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  return null;
}
