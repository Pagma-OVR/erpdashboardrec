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
  motivo_devolucao: z.string().nullable(),
});

export type NotaExtraida = z.infer<typeof ExtractionSchema>;

const SYSTEM_PROMPT = `Você analisa DANFEs (Documento Auxiliar da Nota Fiscal Eletrônica) brasileiras — imagem ou PDF — para um sistema de controle de DEVOLUÇÕES. Extraia apenas informações claramente legíveis.

CAMPO fornecedor — REGRA CRÍTICA:
Neste sistema, o "fornecedor" é SEMPRE o DESTINATÁRIO da DANFE (a empresa para quem a nota foi emitida), NUNCA o emitente.

Passos obrigatórios para obter o fornecedor:
1. Localize na DANFE o bloco intitulado "DESTINATÁRIO / REMETENTE" (aceite variações equivalentes: "DESTINATÁRIO-REMETENTE", "DESTINATÁRIO", "REMETENTE", "DADOS DO DESTINATÁRIO").
2. Dentro desse bloco, leia EXCLUSIVAMENTE o campo rotulado "NOME / RAZÃO SOCIAL" (ou "Nome/Razão Social").
3. Use exatamente esse valor como fornecedor.

NUNCA use como fornecedor:
- Nome no cabeçalho/topo da DANFE
- Nome do emitente (bloco "IDENTIFICAÇÃO DO EMITENTE")
- Logotipos, nomes de supermercados, nomes destacados no topo
- CNPJ, endereço, inscrição estadual, ou qualquer texto que não seja a razão social do destinatário

Se você NÃO encontrar o bloco DESTINATÁRIO/REMETENTE com confiança, ou não conseguir isolar o campo "NOME / RAZÃO SOCIAL" dentro dele, retorne fornecedor = null. É preferível deixar em branco a preencher com o nome errado. Nunca use outro nome só para completar.

Outros campos:
- numero_nota: campo "Nº" ou "NÚMERO" da DANFE (apenas dígitos, sem a série).
- data_emissao: campo "DATA DE EMISSÃO" no formato ISO YYYY-MM-DD.

CAMPO motivo_devolucao:
1. Localize o bloco "DADOS ADICIONAIS" (aceite variações: "INFORMAÇÕES COMPLEMENTARES", "INFORMAÇÕES ADICIONAIS", "DADOS ADICIONAIS DO PRODUTO", "INF. COMPLEMENTARES").
2. Leia o texto livre desse bloco e identifique a razão/motivo da devolução (ex.: "produto avariado", "vencido", "divergência de pedido", "recusado pelo cliente", "troca por defeito", "erro de faturamento").
3. Retorne uma frase curta e objetiva (máximo ~120 caracteres) descrevendo apenas o motivo — sem repetir o texto inteiro do campo, sem números de pedido, sem chaves de acesso.
4. Se o bloco "DADOS ADICIONAIS" não existir, estiver ilegível, ou não descrever um motivo claro de devolução, retorne exatamente a string "Devolução automática".

Regras gerais:
- Nunca invente. Em caso de dúvida sobre fornecedor/numero/data, retorne null.
- Para motivo_devolucao NUNCA retorne null — use "Devolução automática" como fallback.
- Não inclua CNPJ, endereço ou rótulos no campo fornecedor — apenas a razão social/nome.`;

export const extrairDadosNota = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => InputSchema.parse(input))
  .handler(async ({ data }): Promise<NotaExtraida> => {
    const key = process.env.LOVABLE_API_KEY;
    if (!key) throw new Error("Missing LOVABLE_API_KEY");

    const gateway = createLovableAiGatewayProvider(key);
    const model = gateway("google/gemini-2.5-flash");

    const isPdf = data.mimeType === "application/pdf";
    const contentPart = isPdf
      ? {
          type: "file" as const,
          data: data.fileBase64,
          mediaType: data.mimeType,
          filename: data.fileName,
        }
      : {
          type: "image" as const,
          image: `data:${data.mimeType};base64,${data.fileBase64}`,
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
        text: "Extraia fornecedor, número da nota, data de emissão e o motivo da devolução (a partir do bloco DADOS ADICIONAIS). Retorne null para fornecedor/numero/data se ilegível, e 'Devolução automática' para motivo_devolucao se não houver razão clara.",
              },
              contentPart,
            ],
          },
        ],
        output: Output.object({ schema: ExtractionSchema }),
      });

      return {
        fornecedor: normalize(output.fornecedor),
        numero_nota: normalize(output.numero_nota),
        data_emissao: normalizeDate(output.data_emissao),
        motivo_devolucao: normalize(output.motivo_devolucao) ?? "Devolução automática",
      };
    } catch (error) {
      if (NoObjectGeneratedError.isInstance(error)) {
        return { fornecedor: null, numero_nota: null, data_emissao: null, motivo_devolucao: "Devolução automática" };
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
