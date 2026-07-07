import { supabase } from "@/integrations/supabase/client";
import type { Tables, TablesInsert, TablesUpdate } from "@/integrations/supabase/types";

export type Nota = Tables<"notas_fiscais">;

export async function listar(): Promise<Nota[]> {
  const { data, error } = await supabase
    .from("notas_fiscais")
    .select("*")
    .order("data_cadastro", { ascending: false });
  if (error) throw error;
  return (data ?? []) as Nota[];
}

export async function obter(id: string): Promise<Nota | null> {
  const { data, error } = await supabase
    .from("notas_fiscais")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return (data as Nota) ?? null;
}

export async function criar(payload: TablesInsert<"notas_fiscais">) {
  const { data, error } = await supabase
    .from("notas_fiscais")
    .insert(payload)
    .select("*")
    .single();
  if (error) throw error;
  return data as Nota;
}

export async function atualizar(id: string, patch: TablesUpdate<"notas_fiscais">) {
  const { data, error } = await supabase
    .from("notas_fiscais")
    .update(patch)
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw error;
  return data as Nota;
}

export async function remover(id: string) {
  const { error } = await supabase.from("notas_fiscais").delete().eq("id", id);
  if (error) throw error;
}
