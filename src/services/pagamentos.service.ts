import { supabase } from "@/integrations/supabase/client";
import type { Tables, TablesInsert, TablesUpdate } from "@/integrations/supabase/types";

export type Pagamento = Tables<"pagamentos">;

export async function listar(filtros?: {
  canhotoId?: string;
  notaId?: string;
  status?: Pagamento["status"];
}): Promise<Pagamento[]> {
  let q = supabase.from("pagamentos").select("*").order("created_at", { ascending: false });
  if (filtros?.canhotoId) q = q.eq("canhoto_id", filtros.canhotoId);
  if (filtros?.notaId) q = q.eq("nota_id", filtros.notaId);
  if (filtros?.status) q = q.eq("status", filtros.status);
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []) as Pagamento[];
}

export async function criar(payload: TablesInsert<"pagamentos">) {
  const { data, error } = await supabase
    .from("pagamentos")
    .insert(payload)
    .select("*")
    .single();
  if (error) throw error;
  return data as Pagamento;
}

export async function atualizar(id: string, patch: TablesUpdate<"pagamentos">) {
  const { data, error } = await supabase
    .from("pagamentos")
    .update(patch)
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw error;
  return data as Pagamento;
}

export async function marcarComoPago(id: string, metodo?: string) {
  return atualizar(id, { status: "pago", pago_em: new Date().toISOString(), metodo: metodo ?? null });
}

export async function remover(id: string) {
  const { error } = await supabase.from("pagamentos").delete().eq("id", id);
  if (error) throw error;
}
