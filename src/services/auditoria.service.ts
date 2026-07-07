import { supabase } from "@/integrations/supabase/client";
import type { Tables, TablesInsert } from "@/integrations/supabase/types";

export type EventoAuditoria = Tables<"auditoria">;

export async function registrar(evento: Omit<TablesInsert<"auditoria">, "ator"> & { ator?: string | null }) {
  const ator = evento.ator ?? (await supabase.auth.getUser()).data.user?.id ?? null;
  const { error } = await supabase.from("auditoria").insert({ ...evento, ator: ator ?? undefined } as TablesInsert<"auditoria">);
  if (error) console.warn("[auditoria] falhou:", error.message);
}

export async function listarPorEntidade(entidade: string, entidadeId: string): Promise<EventoAuditoria[]> {
  const { data, error } = await supabase
    .from("auditoria")
    .select("*")
    .eq("entidade", entidade)
    .eq("entidade_id", entidadeId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data ?? [];
}
