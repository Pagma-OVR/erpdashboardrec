import { supabase } from "@/integrations/supabase/client";

export const BUCKET_AVARIAS = "avarias";

export type AvariaStatus =
  | "aguardando_analise"
  | "separado"
  | "aguardando_devolucao"
  | "devolvido"
  | "descartado"
  | "finalizado";

export type AvariaOrigem = "cd" | "loja" | "fornecedor" | "transporte" | "outro";

export type Avaria = {
  id: string;
  criado_por: string;
  data_registro: string;
  fornecedor: string;
  fornecedor_id: string | null;
  produto: string;
  codigo: string | null;
  quantidade_total: number;
  quantidade_aproveitavel: number;
  quantidade_descarte: number;
  origem: AvariaOrigem;
  motivo: string | null;
  observacoes: string | null;
  responsavel: string | null;
  status: AvariaStatus;
  finalizada_em: string | null;
  nota_id: string | null;
  canhoto_id: string | null;
  pagamento_id: string | null;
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
  aguardando_analise: "Aguardando análise",
  separado: "Separado",
  aguardando_devolucao: "Aguardando devolução",
  devolvido: "Devolvido ao fornecedor",
  descartado: "Descartado",
  finalizado: "Finalizado",
};

export const STATUS_ORDER: AvariaStatus[] = [
  "aguardando_analise",
  "separado",
  "aguardando_devolucao",
  "devolvido",
  "descartado",
  "finalizado",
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

export function diasDesde(dataISO: string): number {
  const t = new Date(dataISO.length <= 10 ? dataISO + "T00:00:00" : dataISO).getTime();
  return Math.max(0, Math.floor((Date.now() - t) / 86_400_000));
}
