import { supabase } from "@/integrations/supabase/client";
import type { Tables, TablesInsert, TablesUpdate } from "@/integrations/supabase/types";
import { normalizarTexto } from "./format";

export type Fornecedor = Tables<"fornecedores">;

export function normalizarNome(v: string): string {
  return normalizarTexto(v);
}

export async function listar(): Promise<Fornecedor[]> {
  const { data, error } = await supabase
    .from("fornecedores")
    .select("*")
    .order("nome", { ascending: true });
  if (error) throw error;
  return data ?? [];
}

/** Lista nomes únicos combinando cadastro e histórico de notas/canhotos. */
export async function listarNomes(): Promise<string[]> {
  const [f, n, c] = await Promise.all([
    supabase.from("fornecedores").select("nome").order("nome"),
    supabase.from("notas_fiscais").select("fornecedor"),
    supabase.from("canhotos_retidos").select("fornecedor"),
  ]);
  const seen = new Set<string>();
  const out: string[] = [];
  const push = (v?: string | null) => {
    const s = (v ?? "").trim();
    if (!s) return;
    const k = normalizarNome(s);
    if (!seen.has(k)) {
      seen.add(k);
      out.push(s);
    }
  };
  (f.data ?? []).forEach((r) => push(r.nome));
  (n.data ?? []).forEach((r) => push(r.fornecedor));
  (c.data ?? []).forEach((r) => push(r.fornecedor));
  return out.sort((a, b) => a.localeCompare(b, "pt-BR"));
}

export async function obterOuCriarPorNome(
  nome: string,
  criadoPor: string,
): Promise<Fornecedor | null> {
  const alvo = nome.trim();
  if (!alvo) return null;
  const { data: existente } = await supabase
    .from("fornecedores")
    .select("*")
    .eq("criado_por", criadoPor)
    .ilike("nome", alvo)
    .maybeSingle();
  if (existente) return existente as Fornecedor;
  const { data, error } = await supabase
    .from("fornecedores")
    .insert({ nome: alvo, criado_por: criadoPor })
    .select("*")
    .single();
  if (error) throw error;
  return data as Fornecedor;
}

export async function criar(payload: TablesInsert<"fornecedores">) {
  const { data, error } = await supabase
    .from("fornecedores")
    .insert(payload)
    .select("*")
    .single();
  if (error) throw error;
  return data;
}

export async function atualizar(id: string, patch: TablesUpdate<"fornecedores">) {
  const { data, error } = await supabase
    .from("fornecedores")
    .update(patch)
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw error;
  return data;
}

export async function remover(id: string) {
  const { error } = await supabase.from("fornecedores").delete().eq("id", id);
  if (error) throw error;
}
