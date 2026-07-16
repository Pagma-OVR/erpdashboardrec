import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { supabaseForUser } from "../supabase-user";

export default defineTool({
  name: "search_catalogo",
  title: "Buscar produto no catálogo",
  description:
    "Busca produtos no Catálogo por SKU, EAN, DUN ou trecho da descrição. Retorna até 20 resultados.",
  inputSchema: {
    termo: z.string().min(1).describe("Termo de busca: SKU, EAN, DUN ou parte da descrição."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ termo }, ctx) => {
    if (!ctx.isAuthenticated())
      return { content: [{ type: "text", text: "Não autenticado" }], isError: true };
    const sb = supabaseForUser(ctx);
    const t = termo.trim();
    const like = `%${t}%`;
    const { data, error } = await sb
      .from("produtos_catalogo")
      .select("id, sku, descricao, ean, dun, categoria, unidade, fornecedor_id, ativo")
      .or(`sku.ilike.${like},descricao.ilike.${like},ean.ilike.${like},dun.ilike.${like}`)
      .limit(20);
    if (error)
      return { content: [{ type: "text", text: error.message }], isError: true };
    return {
      content: [{ type: "text", text: JSON.stringify(data ?? [], null, 2) }],
      structuredContent: { produtos: data ?? [] },
    };
  },
});
