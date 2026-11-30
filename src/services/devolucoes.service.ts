import { db } from "./db";
import type { DevolucaoMotivo } from "@/lib/cargas";

export const FOTOS_BUCKET = "devolucao-fotos";

export type Devolucao = {
  id: string;
  carga_id: string;
  nota_id: string | null;
  tipo: "total" | "parcial";
  motivo: DevolucaoMotivo;
  valor: number | null;
  observacoes: string | null;
  created_at: string;
};
export type DevolucaoItem = { id: string; devolucao_id: string; produto_id: string | null; sku: string | null; ean: string | null; descricao: string; quantidade: number };
export type DevolucaoFoto = { id: string; devolucao_id: string; path: string; nome: string | null };

export type ItemNovo = { produto_id: string | null; sku: string | null; ean: string | null; descricao: string; quantidade: number };

export async function listar(params?: { desde?: string; ate?: string; cargaId?: string }) {
  let q = db.from("devolucoes").select("*").order("created_at", { ascending: false }).limit(2000);
  if (params?.cargaId) q = q.eq("carga_id", params.cargaId);
  if (params?.desde) q = q.gte("created_at", params.desde);
  if (params?.ate) q = q.lte("created_at", params.ate);
  const { data, error } = await q;
  if (error) throw error;
  return (data ?? []) as Devolucao[];
}

export async function itens(devolucaoIds: string[]) {
  if (!devolucaoIds.length) return [] as DevolucaoItem[];
  const { data, error } = await db.from("devolucao_itens").select("*").in("devolucao_id", devolucaoIds);
  if (error) throw error;
  return (data ?? []) as DevolucaoItem[];
}

export async function fotos(devolucaoIds: string[]) {
  if (!devolucaoIds.length) return [] as DevolucaoFoto[];
  const { data, error } = await db.from("devolucao_fotos").select("*").in("devolucao_id", devolucaoIds);
  if (error) throw error;
  return (data ?? []) as DevolucaoFoto[];
}

export async function registrar(params: {
  userId: string;
  cargaId: string;
  notaId: string | null;
  tipo: "total" | "parcial";
  motivo: DevolucaoMotivo;
  motivoTexto: string;
  valor: number | null;
  observacoes: string | null;
  itens: ItemNovo[];
  arquivos: File[];
}) {
  const { data, error } = await db
    .from("devolucoes")
    .insert({
      criado_por: params.userId,
      carga_id: params.cargaId,
      nota_id: params.notaId,
      tipo: params.tipo,
      motivo: params.motivo,
      valor: params.valor,
      observacoes: params.observacoes,
    })
    .select("*")
    .single();
  if (error) throw error;
  const dev = data as Devolucao;
  if (params.itens.length) {
    const { error: e2 } = await db
      .from("devolucao_itens")
      .insert(params.itens.map((i) => ({ ...i, criado_por: params.userId, devolucao_id: dev.id })));
    if (e2) throw e2;
  }
  for (const f of params.arquivos) {
    const ext = f.name.split(".").pop() || "jpg";
    const path = `${params.userId}/${dev.id}/${crypto.randomUUID()}.${ext}`;
    const { error: up } = await db.storage.from(FOTOS_BUCKET).upload(path, f, { contentType: f.type });
    if (up) throw up;
    const { error: e3 } = await db.from("devolucao_fotos").insert({ criado_por: params.userId, devolucao_id: dev.id, path, nome: f.name });
    if (e3) throw e3;
  }
  if (params.notaId) {
    await db.from("notas_fiscais").update({ motivo_devolucao: params.motivoTexto }).eq("id", params.notaId);
  }
  return dev;
}

export async function remover(id: string) {
  const { error } = await db.from("devolucoes").delete().eq("id", id);
  if (error) throw error;
}

export async function urlFoto(path: string) {
  const { data } = await db.storage.from(FOTOS_BUCKET).createSignedUrl(path, 600);
  return data?.signedUrl ?? null;
}
