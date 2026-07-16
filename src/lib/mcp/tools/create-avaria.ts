import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { supabaseForUser } from "../supabase-user";

export default defineTool({
  name: "create_avaria",
  title: "Registrar nova ocorrência de avaria",
  description:
    "Cria uma nova ocorrência de troca e avaria. Informe o produto (id do catálogo OU descrição livre), fornecedor, quantidades, origem, destino previsto e motivo.",
  inputSchema: {
    produto_id: z.string().uuid().optional().describe("ID do produto no Catálogo (opcional)."),
    produto: z.string().min(1).describe("Descrição do produto (obrigatório se não houver produto_id)."),
    fornecedor: z.string().min(1),
    quantidade_total: z.number().int().min(1),
    quantidade_aproveitavel: z.number().int().min(0).default(0),
    origem: z.enum(["cd", "loja", "fornecedor", "transporte", "outro"]).default("cd"),
    destino_previsto: z
      .enum([
        "aguardando_definicao",
        "devolver_fornecedor",
        "descartar",
        "transferir_loja",
        "aproveitamento_interno",
      ])
      .default("aguardando_definicao"),
    motivo: z.string().min(1),
    observacoes: z.string().optional(),
  },
  annotations: { readOnlyHint: false, destructiveHint: false, openWorldHint: false },
  handler: async (input, ctx) => {
    if (!ctx.isAuthenticated())
      return { content: [{ type: "text", text: "Não autenticado" }], isError: true };
    if (input.quantidade_aproveitavel > input.quantidade_total)
      return {
        content: [{ type: "text", text: "quantidade_aproveitavel não pode exceder quantidade_total" }],
        isError: true,
      };
    const sb = supabaseForUser(ctx);

    let snapshot: {
      sku: string | null;
      ean: string | null;
      dun: string | null;
      categoria: string | null;
      fornecedor_id: string | null;
      produto: string;
    } = {
      sku: null,
      ean: null,
      dun: null,
      categoria: null,
      fornecedor_id: null,
      produto: input.produto,
    };

    if (input.produto_id) {
      const { data: p } = await sb
        .from("produtos_catalogo")
        .select("descricao, sku, ean, dun, categoria, fornecedor_id")
        .eq("id", input.produto_id)
        .maybeSingle();
      if (p) {
        snapshot = {
          sku: p.sku,
          ean: p.ean,
          dun: p.dun,
          categoria: p.categoria,
          fornecedor_id: p.fornecedor_id,
          produto: p.descricao || input.produto,
        };
      }
    }

    const { data, error } = await sb
      .from("avarias")
      .insert({
        criado_por: ctx.getUserId()!,
        fornecedor: input.fornecedor,
        produto: snapshot.produto,
        produto_id: input.produto_id ?? null,
        sku: snapshot.sku,
        ean: snapshot.ean,
        dun: snapshot.dun,
        categoria: snapshot.categoria,
        fornecedor_id: snapshot.fornecedor_id,
        quantidade_total: input.quantidade_total,
        quantidade_aproveitavel: input.quantidade_aproveitavel,
        origem: input.origem,
        destino_previsto: input.destino_previsto,
        motivo: input.motivo,
        observacoes: input.observacoes ?? null,
        status: "em_analise",
      })
      .select("id, data_registro, status, destino_previsto")
      .single();

    if (error)
      return { content: [{ type: "text", text: error.message }], isError: true };
    return {
      content: [{ type: "text", text: `Ocorrência criada: ${data.id}` }],
      structuredContent: { avaria: data },
    };
  },
});
