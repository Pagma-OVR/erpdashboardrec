import { db } from "./db";
import { marcosParaStatus, podeTransitar, type CargaStatus } from "@/lib/cargas";
import type { CanhotoStatus } from "@/lib/cargas";

export type Carga = {
  id: string;
  criado_por: string;
  fornecedor: string;
  fornecedor_id: string | null;
  placa: string | null;
  motorista: string | null;
  tipo_veiculo: string | null;
  transportadora: string | null;
  doca: string | null;
  volumes: number | null;
  peso: number | null;
  observacoes: string | null;
  status: CargaStatus;
  chegada_em: string;
  triagem_inicio_em: string | null;
  liberacao_doca_em: string | null;
  conferencia_inicio_em: string | null;
  conferencia_fim_em: string | null;
  saida_em: string | null;
  conferente: string | null;
  created_at: string;
  updated_at: string;
};

export type NotaCarga = {
  id: string;
  numero_nota: string | null;
  fornecedor: string;
  valor_nota: number | null;
  status: string;
  canhoto_status: CanhotoStatus;
  carga_id: string | null;
  data_emissao: string;
};

export type CargaEvento = {
  id: string;
  status_anterior: CargaStatus | null;
  status_novo: CargaStatus;
  created_at: string;
};

export async function listar(params?: { desde?: string; ate?: string; abertas?: boolean }): Promise<Carga[]> {
  const out: Carga[] = [];
  for (let from = 0; ; from += 1000) {
    let q = db.from("cargas").select("*").order("chegada_em", { ascending: false }).range(from, from + 999);
    if (params?.desde) q = q.gte("chegada_em", params.desde);
    if (params?.ate) q = q.lte("chegada_em", params.ate);
    if (params?.abertas) q = q.not("status", "in", "(finalizada,cancelada)");
    const { data, error } = await q;
    if (error) throw error;
    out.push(...((data ?? []) as Carga[]));
    if (!data || data.length < 1000) break;
  }
  return out;
}

export async function obter(id: string): Promise<Carga | null> {
  const { data, error } = await db.from("cargas").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  return (data as Carga) ?? null;
}

export async function criar(payload: Partial<Carga> & { fornecedor: string; criado_por: string }) {
  const { data, error } = await db.from("cargas").insert(payload).select("*").single();
  if (error) throw error;
  return data as Carga;
}

export async function atualizar(id: string, patch: Partial<Carga>) {
  const { data, error } = await db.from("cargas").update(patch).eq("id", id).select("*").single();
  if (error) throw error;
  return data as Carga;
}

export async function avancar(carga: Carga, para: CargaStatus, extra?: Partial<Carga>) {
  if (!podeTransitar(carga.status, para)) throw new Error("Mudança de etapa não permitida.");
  const marcos = marcosParaStatus(para, carga, new Date().toISOString());
  return atualizar(carga.id, { ...marcos, ...extra, status: para });
}

export async function remover(id: string) {
  const { error } = await db.from("cargas").delete().eq("id", id);
  if (error) throw error;
}

export async function eventos(cargaId: string): Promise<CargaEvento[]> {
  const { data, error } = await db
    .from("carga_eventos")
    .select("id,status_anterior,status_novo,created_at")
    .eq("carga_id", cargaId)
    .order("created_at", { ascending: true });
  if (error) throw error;
  return (data ?? []) as CargaEvento[];
}

const NOTA_COLS = "id,numero_nota,fornecedor,valor_nota,status,canhoto_status,carga_id,data_emissao";

export async function notasDaCarga(cargaId: string): Promise<NotaCarga[]> {
  const { data, error } = await db.from("notas_fiscais").select(NOTA_COLS).eq("carga_id", cargaId);
  if (error) throw error;
  return (data ?? []) as NotaCarga[];
}

export async function notasPorCargas(ids: string[]): Promise<NotaCarga[]> {
  const out: NotaCarga[] = [];
  for (let i = 0; i < ids.length; i += 200) {
    const { data, error } = await db.from("notas_fiscais").select(NOTA_COLS).in("carga_id", ids.slice(i, i + 200));
    if (error) throw error;
    out.push(...((data ?? []) as NotaCarga[]));
  }
  return out;
}

export async function notasSemCarga(termo: string): Promise<NotaCarga[]> {
  let q = db.from("notas_fiscais").select(NOTA_COLS).is("carga_id", null).order("data_cadastro", { ascending: false }).limit(30);
  const t = termo.trim();
  if (t) q = q.or(`fornecedor.ilike.%${t.replace(/[%,()]/g, "")}%,numero_nota.ilike.%${t.replace(/[%,()]/g, "")}%`);
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []) as NotaCarga[];
}

export async function vincularNota(notaId: string, cargaId: string | null) {
  const { error } = await db.from("notas_fiscais").update({ carga_id: cargaId }).eq("id", notaId);
  if (error) throw error;
}

export async function atualizarCanhoto(notaId: string, status: CanhotoStatus) {
  const { error } = await db.from("notas_fiscais").update({ canhoto_status: status }).eq("id", notaId);
  if (error) throw error;
}

export async function pendenciasDoFornecedor(fornecedor: string) {
  const { data, error } = await db
    .from("notas_pendencias")
    .select("id,numero_nota,fornecedor,status")
    .ilike("fornecedor", `%${fornecedor.trim().replace(/[%,()]/g, "")}%`)
    .eq("status", "pendente")
    .limit(50);
  if (error) return [];
  return (data ?? []) as { id: string; numero_nota: string | null; fornecedor: string | null; status: string }[];
}
