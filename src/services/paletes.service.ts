import { supabase } from "@/integrations/supabase/client";
import type { Avaria } from "./avarias.service";

export type PaleteStatus =
  | "em_montagem"
  | "expedido"
  | "aguardando_devolucao_fornecedor"
  | "finalizado"
  | "cancelado";

export const PALETE_STATUS_LABEL: Record<PaleteStatus, string> = {
  em_montagem: "Em montagem",
  expedido: "Expedido",
  aguardando_devolucao_fornecedor: "Aguardando devolução fornecedor",
  finalizado: "Finalizado",
  cancelado: "Cancelado",
};

export const PALETE_STATUS_ORDER: PaleteStatus[] = [
  "em_montagem",
  "expedido",
  "aguardando_devolucao_fornecedor",
  "finalizado",
  "cancelado",
];

export type NotaFaturamento = { nf: string; loja: string };

export type Palete = {
  id: string;
  codigo: string;
  criado_por: string;
  status: PaleteStatus;
  responsavel: string | null;
  loja_destino: string | null;
  transportadora: string | null;
  observacoes: string | null;
  observacoes_finais: string | null;
  notas_fiscais: string[];
  notas_faturamento: NotaFaturamento[];
  data_expedicao: string | null;
  created_at: string;
  updated_at: string;
};

export type PaleteComTotais = Palete & {
  totalProdutos: number;
  totalUnidades: number;
  totalDistribuicao: number;
  totalDescarte: number;
};

export async function listar(): Promise<PaleteComTotais[]> {
  const { data: rows, error } = await supabase
    .from("paletes" as never)
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw error;
  const paletes = (rows ?? []) as unknown as Palete[];
  if (paletes.length === 0) return [];
  const ids = paletes.map((p) => p.id);
  const { data: aRows, error: aErr } = await supabase
    .from("avarias" as never)
    .select("lote_id, quantidade_total, quantidade_aproveitavel, quantidade_descarte")
    .in("lote_id", ids);
  if (aErr) throw aErr;
  const items = (aRows ?? []) as unknown as Array<{
    lote_id: string;
    quantidade_total: number;
    quantidade_aproveitavel: number;
    quantidade_descarte: number;
  }>;
  const agg = new Map<string, { prod: number; total: number; dist: number; desc: number }>();
  for (const it of items) {
    const cur = agg.get(it.lote_id) ?? { prod: 0, total: 0, dist: 0, desc: 0 };
    cur.prod += 1;
    cur.total += Number(it.quantidade_total || 0);
    cur.dist += Number(it.quantidade_aproveitavel || 0);
    cur.desc += Number(it.quantidade_descarte || 0);
    agg.set(it.lote_id, cur);
  }
  return paletes.map((p) => {
    const a = agg.get(p.id) ?? { prod: 0, total: 0, dist: 0, desc: 0 };
    return {
      ...p,
      totalProdutos: a.prod,
      totalUnidades: a.total,
      totalDistribuicao: a.dist,
      totalDescarte: a.desc,
    };
  });
}

export async function obter(id: string): Promise<Palete | null> {
  const { data, error } = await supabase
    .from("paletes" as never)
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return (data as unknown as Palete) ?? null;
}

export async function listarItens(paleteId: string): Promise<Avaria[]> {
  const { data, error } = await supabase
    .from("avarias" as never)
    .select("*")
    .eq("lote_id", paleteId)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return (data ?? []) as unknown as Avaria[];
}

export async function criar(payload: {
  criado_por: string;
  responsavel?: string | null;
  observacoes?: string | null;
}): Promise<Palete> {
  const { data, error } = await supabase
    .from("paletes" as never)
    .insert({
      criado_por: payload.criado_por,
      responsavel: payload.responsavel ?? null,
      observacoes: payload.observacoes ?? null,
    } as never)
    .select("*")
    .single();
  if (error) throw error;
  return data as unknown as Palete;
}

export async function atualizar(id: string, patch: Partial<Palete>): Promise<Palete> {
  const { data, error } = await supabase
    .from("paletes" as never)
    .update(patch as never)
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw error;
  return data as unknown as Palete;
}

export async function finalizar(
  id: string,
  dados: {
    notas_faturamento: NotaFaturamento[];
    data_expedicao: string;
    transportadora?: string | null;
    observacoes_finais?: string | null;
  },
): Promise<Palete> {
  const lojas = Array.from(
    new Set(dados.notas_faturamento.map((n) => n.loja.trim()).filter(Boolean)),
  );
  return atualizar(id, {
    status: "expedido",
    loja_destino: lojas.join(" • ") || null,
    notas_faturamento: dados.notas_faturamento,
    notas_fiscais: dados.notas_faturamento.map((n) => n.nf),
    data_expedicao: dados.data_expedicao,
    transportadora: dados.transportadora ?? null,
    observacoes_finais: dados.observacoes_finais ?? null,
  });
}

export async function remover(id: string) {
  // remove itens vinculados primeiro
  await supabase.from("avarias" as never).delete().eq("lote_id", id);
  const { error } = await supabase.from("paletes" as never).delete().eq("id", id);
  if (error) throw error;
}

export function statusBadgeClasses(s: PaleteStatus): string {
  switch (s) {
    case "em_montagem":
      return "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200";
    case "expedido":
      return "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200";
    case "aguardando_devolucao_fornecedor":
      return "bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-200";
    case "finalizado":
      return "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200";
    case "cancelado":
      return "bg-muted text-muted-foreground";
  }
}
