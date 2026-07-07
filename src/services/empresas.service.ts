import { supabase } from "@/integrations/supabase/client";
import type { Tables, TablesInsert, TablesUpdate } from "@/integrations/supabase/types";

export type Empresa = Tables<"empresas">;

export async function listar(): Promise<Empresa[]> {
  const { data, error } = await supabase
    .from("empresas")
    .select("*")
    .eq("ativo", true)
    .order("nome");
  if (error) throw error;
  return data ?? [];
}

export async function criar(payload: TablesInsert<"empresas">) {
  const { data, error } = await supabase
    .from("empresas")
    .insert(payload)
    .select("*")
    .single();
  if (error) throw error;
  return data;
}

export async function atualizar(id: string, patch: TablesUpdate<"empresas">) {
  const { data, error } = await supabase
    .from("empresas")
    .update(patch)
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw error;
  return data;
}
