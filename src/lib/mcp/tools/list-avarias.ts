import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { supabaseForUser } from "../supabase-user";

export default defineTool({
  name: "list_avarias",
  title: "Listar troca e avaria",
  description:
    "Lista ocorrências de troca e avaria do usuário, opcionalmente filtradas por status. Ordena da mais recente para a mais antiga.",
  inputSchema: {
    status: z
      .enum([
        "em_analise",
        "aguardando_decisao",
        "aguardando_devolucao",
        "aguardando_coleta",
        "finalizado",
      ])
      .optional()
      .describe("Filtro opcional por status operacional."),
    limit: z.number().int().min(1).max(100).optional().describe("Máximo de resultados (padrão 25)."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ status, limit }, ctx) => {
    if (!ctx.isAuthenticated())
      return { content: [{ type: "text", text: "Não autenticado" }], isError: true };
    const sb = supabaseForUser(ctx);
    let q = sb
      .from("avarias")
      .select(
        "id, data_registro, fornecedor, produto, sku, ean, quantidade_total, status, destino_previsto, motivo, ultima_movimentacao",
      )
      .order("data_registro", { ascending: false })
      .limit(limit ?? 25);
    if (status) q = q.eq("status", status);
    const { data, error } = await q;
    if (error)
      return { content: [{ type: "text", text: error.message }], isError: true };
    return {
      content: [{ type: "text", text: JSON.stringify(data ?? [], null, 2) }],
      structuredContent: { avarias: data ?? [] },
    };
  },
});
