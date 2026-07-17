import { supabase } from "@/integrations/supabase/client";
import type { ProdutoCatalogo } from "./catalogo.service";

export const BUCKET_AVARIAS = "avarias";

/**
 * Fluxo operacional de pendências:
 * em_analise → aguardando_decisao → aguardando_devolucao / aguardando_coleta → finalizado
 */
export type AvariaStatus =
  | "em_analise"
  | "aguardando_decisao"
  | "aguardando_devolucao"
  | "aguardando_coleta"
  | "finalizado";

export type AvariaDestino =
  | "aguardando_definicao"
  | "devolver_fornecedor"
  | "descartar"
  | "transferir_loja"
  | "aproveitamento_interno";

export type AvariaOrigem = "cd" | "loja" | "fornecedor" | "transporte" | "outro";

export type Avaria = {
  id: string;
  criado_por: string;
  data_registro: string;
  fornecedor: string;
  fornecedor_id: string | null;
  produto: string;
  produto_id: string | null;
  sku: string | null;
  ean: string | null;
  dun: string | null;
  categoria: string | null;
  codigo: string | null;
  quantidade_total: number;
  quantidade_aproveitavel: number;
  quantidade_descarte: number;
  origem: AvariaOrigem;
  motivo: string | null;
  observacoes: string | null;
  responsavel: string | null;
  status: AvariaStatus;
  destino_previsto: AvariaDestino;
  ultima_movimentacao: string;
  finalizada_em: string | null;
  nota_id: string | null;
  canhoto_id: string | null;
  pagamento_id: string | null;
  lote_id: string | null;
  created_at: string;
  updated_at: string;
};

export type AvariaFoto = {
  id: string;
  avaria_id: string;
  criado_por: string;
  path: string;
  nome: string;
  created_at: string;
};

export type AvariaHistorico = {
  id: string;
  avaria_id: string;
  criado_por: string;
  acao: string;
  campo: string | null;
  valor_anterior: string | null;
  valor_novo: string | null;
  created_at: string;
};

export const STATUS_LABEL: Record<AvariaStatus, string> = {
  em_analise: "Em análise",
  aguardando_decisao: "Aguardando decisão",
  aguardando_devolucao: "Aguardando devolução",
  aguardando_coleta: "Aguardando coleta",
  finalizado: "Finalizado",
};

export const STATUS_ORDER: AvariaStatus[] = [
  "em_analise",
  "aguardando_decisao",
  "aguardando_devolucao",
  "aguardando_coleta",
  "finalizado",
];

export const DESTINO_LABEL: Record<AvariaDestino, string> = {
  aguardando_definicao: "Aguardando definição",
  devolver_fornecedor: "Devolver ao fornecedor",
  descartar: "Descartar",
  transferir_loja: "Transferência para loja",
  aproveitamento_interno: "Aproveitamento interno",
};

export const DESTINO_ORDER: AvariaDestino[] = [
  "aguardando_definicao",
  "devolver_fornecedor",
  "descartar",
  "transferir_loja",
  "aproveitamento_interno",
];

export const ORIGEM_LABEL: Record<AvariaOrigem, string> = {
  cd: "Centro de Distribuição",
  loja: "Loja",
  fornecedor: "Fornecedor",
  transporte: "Transporte",
  outro: "Outro",
};

export const ORIGEM_ORDER: AvariaOrigem[] = ["cd", "loja", "fornecedor", "transporte", "outro"];

// --------- CRUD avarias ---------
export async function listar(): Promise<Avaria[]> {
  const { data, error } = await supabase
    .from("avarias" as never)
    .select("*")
    .order("data_registro", { ascending: false });
  if (error) throw error;
  return ((data ?? []) as unknown) as Avaria[];
}

export async function obter(id: string): Promise<Avaria | null> {
  const { data, error } = await supabase
    .from("avarias" as never)
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return (data as unknown as Avaria) ?? null;
}

export async function criar(payload: Partial<Avaria> & { criado_por: string; fornecedor: string; produto: string }) {
  const { data, error } = await supabase
    .from("avarias" as never)
    .insert(payload as never)
    .select("*")
    .single();
  if (error) throw error;
  return data as unknown as Avaria;
}

/** Cria ocorrência a partir de um produto do catálogo (snapshot dos campos). */
export async function criarComProduto(params: {
  userId: string;
  produto: ProdutoCatalogo | null;
  produtoManual?: { nome: string; codigo?: string | null };
  fornecedor: string;
  quantidade_total: number;
  quantidade_aproveitavel: number;
  quantidade_descarte: number;
  origem: AvariaOrigem;
  destino_previsto: AvariaDestino;
  motivo?: string | null;
  observacoes?: string | null;
  responsavel?: string | null;
  lote_id?: string | null;
}) {
  const p = params.produto;
  return criar({
    criado_por: params.userId,
    fornecedor: params.fornecedor,
    produto: p?.descricao ?? params.produtoManual?.nome ?? "",
    produto_id: p?.id ?? null,
    sku: p?.sku ?? null,
    ean: p?.ean ?? null,
    dun: p?.dun ?? null,
    categoria: p?.categoria ?? null,
    codigo: p?.sku ?? params.produtoManual?.codigo ?? null,
    quantidade_total: params.quantidade_total,
    quantidade_aproveitavel: params.quantidade_aproveitavel,
    quantidade_descarte: params.quantidade_descarte,
    origem: params.origem,
    destino_previsto: params.destino_previsto,
    motivo: params.motivo ?? null,
    observacoes: params.observacoes ?? null,
    responsavel: params.responsavel ?? null,
    lote_id: params.lote_id ?? null,
  });
}

export async function atualizar(id: string, patch: Partial<Avaria>) {
  const { data, error } = await supabase
    .from("avarias" as never)
    .update(patch as never)
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw error;
  return data as unknown as Avaria;
}

export async function alterarStatus(id: string, status: AvariaStatus) {
  return atualizar(id, { status });
}

export async function alterarDestino(id: string, destino_previsto: AvariaDestino) {
  return atualizar(id, { destino_previsto });
}

export async function remover(id: string) {
  const { error } = await supabase.from("avarias" as never).delete().eq("id", id);
  if (error) throw error;
}

// --------- Fotos ---------
export async function listarFotos(avariaId: string): Promise<AvariaFoto[]> {
  const { data, error } = await supabase
    .from("avaria_fotos" as never)
    .select("*")
    .eq("avaria_id", avariaId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return ((data ?? []) as unknown) as AvariaFoto[];
}

export async function adicionarFoto(params: {
  avariaId: string;
  userId: string;
  file: File;
}): Promise<AvariaFoto> {
  const ext = params.file.name.split(".").pop() || "bin";
  const path = `${params.userId}/${params.avariaId}/${crypto.randomUUID()}.${ext}`;
  const up = await supabase.storage.from(BUCKET_AVARIAS).upload(path, params.file, {
    cacheControl: "3600",
    upsert: false,
    contentType: params.file.type,
  });
  if (up.error) throw up.error;
  const { data, error } = await supabase
    .from("avaria_fotos" as never)
    .insert({
      avaria_id: params.avariaId,
      criado_por: params.userId,
      path,
      nome: params.file.name,
    } as never)
    .select("*")
    .single();
  if (error) {
    await supabase.storage.from(BUCKET_AVARIAS).remove([path]);
    throw error;
  }
  await supabase.from("avaria_historico" as never).insert({
    avaria_id: params.avariaId,
    criado_por: params.userId,
    acao: "foto",
    campo: "fotos",
    valor_novo: params.file.name,
  } as never);
  return data as unknown as AvariaFoto;
}

export async function removerFoto(foto: AvariaFoto) {
  await supabase.storage.from(BUCKET_AVARIAS).remove([foto.path]);
  const { error } = await supabase.from("avaria_fotos" as never).delete().eq("id", foto.id);
  if (error) throw error;
}

export async function urlAssinadaFoto(path: string, expiresIn = 600): Promise<string | null> {
  const { data, error } = await supabase.storage
    .from(BUCKET_AVARIAS)
    .createSignedUrl(path, expiresIn);
  if (error) return null;
  return data.signedUrl;
}

// --------- Histórico ---------
export async function listarHistorico(avariaId: string): Promise<AvariaHistorico[]> {
  const { data, error } = await supabase
    .from("avaria_historico" as never)
    .select("*")
    .eq("avaria_id", avariaId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return ((data ?? []) as unknown) as AvariaHistorico[];
}

// --------- Helpers ---------
export function diasDesde(dataISO: string): number {
  const t = new Date(dataISO.length <= 10 ? dataISO + "T00:00:00" : dataISO).getTime();
  return Math.max(0, Math.floor((Date.now() - t) / 86_400_000));
}

export function diasEmAberto(a: Avaria): number {
  return diasDesde(a.data_registro);
}

export function diasUltimaMovimentacao(a: Avaria): number {
  return diasDesde(a.ultima_movimentacao ?? a.updated_at);
}
