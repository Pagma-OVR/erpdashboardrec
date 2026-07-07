import { supabase } from "@/integrations/supabase/client";
import type { Tables, TablesInsert, TablesUpdate } from "@/integrations/supabase/types";

export type Canhoto = Tables<"canhotos_retidos">;

export async function listar(): Promise<Canhoto[]> {
  const { data, error } = await supabase
    .from("canhotos_retidos")
    .select("*")
    .order("data_retencao", { ascending: false });
  if (error) throw error;
  return (data ?? []) as Canhoto[];
}

export async function listarPorNota(notaId: string): Promise<Canhoto[]> {
  const { data, error } = await supabase
    .from("canhotos_retidos")
    .select("*")
    .eq("nota_id", notaId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as Canhoto[];
}

export async function criar(payload: TablesInsert<"canhotos_retidos">) {
  const { data, error } = await supabase
    .from("canhotos_retidos")
    .insert(payload)
    .select("*")
    .single();
  if (error) throw error;
  return data as Canhoto;
}

export async function atualizar(id: string, patch: TablesUpdate<"canhotos_retidos">) {
  const { data, error } = await supabase
    .from("canhotos_retidos")
    .update(patch)
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw error;
  return data as Canhoto;
}

export async function remover(id: string) {
  const { error } = await supabase.from("canhotos_retidos").delete().eq("id", id);
  if (error) throw error;
}

export async function alternarStatus(id: string, status: "pendente" | "resolvido") {
  return atualizar(id, {
    status,
    resolvido_em: status === "resolvido" ? new Date().toISOString() : null,
  });
}
