import { db } from "./db";
import {
  marcoDevolucao, podeAvancarDevolucao,
  type MarcosDevolucao, type StatusDevolucao,
} from "@/lib/notas-devolucao";
import type { DevolucaoMotivo } from "@/lib/cargas";

export type CicloDevolucao = MarcosDevolucao & {
  id: string;
  status_devolucao: StatusDevolucao;
  tipo_devolucao: "total" | "parcial" | null;
  motivo_codigo: DevolucaoMotivo | null;
};

const COLS = "id,status_devolucao,tipo_devolucao,motivo_codigo,emitida_em,enviada_em,creditada_em,concluida_em,cancelada_em";

export async function obter(notaId: string): Promise<CicloDevolucao | null> {
  const { data, error } = await db.from("notas_fiscais").select(COLS).eq("id", notaId).maybeSingle();
  if (error) throw error;
  return (data as CicloDevolucao) ?? null;
}

export async function listarCiclos(ids: string[]): Promise<CicloDevolucao[]> {
  const out: CicloDevolucao[] = [];
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await db.from("notas_fiscais").select(COLS).in("id", ids.slice(i, i + 200));
    if (error) throw error;
    out.push(...((data ?? []) as CicloDevolucao[]));
  }
  return out;
}

export async function avancar(atual: CicloDevolucao, para: StatusDevolucao) {
  if (!podeAvancarDevolucao(atual.status_devolucao, para)) throw new Error("Mudança de status não permitida.");
  const patch = { status_devolucao: para, ...marcoDevolucao(para, atual, new Date().toISOString()) };
  const { error } = await db.from("notas_fiscais").update(patch).eq("id", atual.id);
  if (error) throw error;
}

export async function classificar(notaId: string, patch: { tipo_devolucao: "total" | "parcial" | null; motivo_codigo: DevolucaoMotivo | null }) {
  const { error } = await db.from("notas_fiscais").update(patch).eq("id", notaId);
  if (error) throw error;
}

/** Notas de devolução cadastradas no período (para indicadores). */
export async function noPeriodo(desde: string, ate: string) {
  const { data, error } = await db
    .from("notas_fiscais")
    .select("id,fornecedor,valor_nota,carga_id,status_devolucao,motivo_codigo")
    .gte("data_cadastro", desde)
    .lte("data_cadastro", ate)
    .limit(5000);
  if (error) throw error;
  return (data ?? []) as { id: string; fornecedor: string; valor_nota: number | null; carga_id: string | null; status_devolucao: StatusDevolucao; motivo_codigo: DevolucaoMotivo | null }[];
}

export async function contarAbertas(): Promise<number> {
  const { count, error } = await db
    .from("notas_fiscais")
    .select("id", { count: "exact", head: true })
    .not("status_devolucao", "in", "(concluida,cancelada)");
  if (error) throw error;
  return count ?? 0;
}
