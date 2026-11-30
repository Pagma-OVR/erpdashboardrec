import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { supabaseForUser } from "../supabase-user";

export default defineTool({
  name: "list_cargas",
  title: "Listar cargas",
  description: "Lista as cargas de recebimento (veículo/fornecedor) com etapa atual e horários, mais recentes primeiro.",
  inputSchema: {
    limit: z.number().int().min(1).max(100).optional(),
    somente_abertas: z.boolean().optional(),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ limit, somente_abertas }, ctx) => {
    if (!ctx.isAuthenticated())
      return { content: [{ type: "text", text: "Não autenticado" }], isError: true };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const sb = supabaseForUser(ctx) as any;
    let q = sb.from("cargas").select("*").order("chegada_em", { ascending: false }).limit(limit ?? 25);
    if (somente_abertas) q = q.not("status", "in", "(finalizada,cancelada)");
    const { data, error } = await q;
    if (error) return { content: [{ type: "text", text: error.message }], isError: true };
    return {
      content: [{ type: "text", text: JSON.stringify(data ?? [], null, 2) }],
      structuredContent: { cargas: data ?? [] },
    };
  },
});
