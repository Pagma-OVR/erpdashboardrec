import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft, Download, Pencil, Trash2, FileText, ExternalLink, Send,
  History, MessageSquare, Paperclip, Upload, X, Loader2,
} from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { StatusBadge, PrioridadeBadge } from "@/components/badges";
import {
  ACCEPTED_INPUT, BUCKET, downloadArquivo, formatDate, formatDateTime, formatMoney,
  getSignedUrl, isImagePath, removerArquivo, STATUS_OPTIONS, uploadArquivo, validateFile,
  type Nota, type NotaAnexo, type NotaComentario, type NotaHistorico, type NotaStatus,
} from "@/lib/notas";

export const Route = createFileRoute("/_authenticated/notas/$id/")({
  head: () => ({ meta: [{ title: "Nota fiscal — NotaFiscal ERP" }] }),
  component: NotaView,
});

function NotaView() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [statusChanging, setStatusChanging] = useState(false);

  const { data: nota, isLoading, error } = useQuery({
    queryKey: ["notas", id],
    queryFn: async () => {
      const { data, error } = await supabase.from("notas_fiscais").select("*").eq("id", id).maybeSingle();
      if (error) throw error;
      return data as Nota | null;
    },
  });

  useEffect(() => {
    if (nota?.arquivo_url) getSignedUrl(nota.arquivo_url, 3600).then(setSignedUrl);
  }, [nota?.arquivo_url]);

  const changeStatus = async (novo: NotaStatus) => {
    if (!nota || novo === nota.status) return;
    setStatusChanging(true);
    try {
      const { error } = await supabase.from("notas_fiscais").update({ status: novo }).eq("id", nota.id);
      if (error) throw error;
      toast.success("Status atualizado");
      qc.invalidateQueries({ queryKey: ["notas"] });
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Erro ao atualizar");
    } finally { setStatusChanging(false); }
  };

  const handleDownload = async () => {
    if (!nota?.arquivo_url || !nota.nome_arquivo) return;
    try { await downloadArquivo(nota.arquivo_url, nota.nome_arquivo); }
    catch { toast.error("Falha ao baixar arquivo"); }
  };

  const handleDelete = async () => {
    if (!nota) return;
    setDeleting(true);
    try {
      if (nota.arquivo_url) await removerArquivo(nota.arquivo_url);
      const { error } = await supabase.from("notas_fiscais").delete().eq("id", nota.id);
      if (error) throw error;
      toast.success("Nota excluída");
      qc.invalidateQueries({ queryKey: ["notas"] });
      navigate({ to: "/notas" });
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Erro ao excluir");
    } finally { setDeleting(false); }
  };

  if (isLoading) return <p className="text-muted-foreground">Carregando…</p>;
  if (error || !nota) {
    return (
      <div className="max-w-xl mx-auto text-center py-16">
        <p className="text-muted-foreground mb-4">Nota não encontrada.</p>
        <Button asChild variant="outline"><Link to="/notas"><ArrowLeft className="h-4 w-4 mr-2" />Voltar</Link></Button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-4 min-w-0">
          <Button asChild variant="ghost" size="icon"><Link to="/notas"><ArrowLeft className="h-4 w-4" /></Link></Button>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight truncate">{nota.fornecedor}</h1>
              <StatusBadge status={nota.status} />
              <PrioridadeBadge prioridade={nota.prioridade} />
            </div>
            <p className="text-sm text-muted-foreground mt-1">
              NF {nota.numero_nota ?? "—"}{nota.serie ? `/${nota.serie}` : ""} • Emissão {formatDate(nota.data_emissao)}
              {nota.valor_nota != null && <> • <span className="font-medium text-foreground">{formatMoney(nota.valor_nota)}</span></>}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Select value={nota.status} onValueChange={(v) => changeStatus(v as NotaStatus)} disabled={statusChanging}>
            <SelectTrigger className="w-[220px]"><Send className="h-4 w-4 mr-1.5" /><SelectValue /></SelectTrigger>
            <SelectContent>
              {STATUS_OPTIONS.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}
            </SelectContent>
          </Select>
          {nota.arquivo_url && <Button variant="outline" size="sm" onClick={handleDownload}><Download className="h-4 w-4 mr-1.5" />Baixar</Button>}
          <Button asChild variant="outline" size="sm"><Link to="/notas/$id/editar" params={{ id: nota.id }}><Pencil className="h-4 w-4 mr-1.5" />Editar</Link></Button>
          <Button variant="outline" size="sm" onClick={() => setConfirmDelete(true)} className="text-destructive hover:text-destructive"><Trash2 className="h-4 w-4 mr-1.5" />Excluir</Button>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-5">
        {/* Coluna esquerda: dados */}
        <div className="lg:col-span-2 space-y-4">
          <div className="rounded-xl border bg-card p-5 shadow-sm">
            <h3 className="font-semibold text-sm mb-4">Dados da Nota</h3>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
              <Info label="Empresa" value={nota.empresa} />
              <Info label="Filial" value={nota.filial} />
              <Info label="Nº NF" value={nota.numero_nota} />
              <Info label="Série" value={nota.serie} />
              <Info label="Emissão" value={formatDate(nota.data_emissao)} />
              <Info label="Valor" value={formatMoney(nota.valor_nota)} />
              <Info label="Pedido" value={nota.pedido} />
              <Info label="Transportadora" value={nota.transportadora} />
            </dl>
          </div>
          <div className="rounded-xl border bg-card p-5 shadow-sm">
            <h3 className="font-semibold text-sm mb-4">Devolução</h3>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
              <Info label="Motivo" value={nota.motivo_devolucao} span />
              <Info label="Categoria" value={nota.categoria_devolucao} />
              <Info label="Responsável" value={nota.responsavel} />
              <Info label="Prazo" value={nota.prazo ? formatDate(nota.prazo) : null} />
              <Info label="Finalizada em" value={nota.finalizada_em ? formatDateTime(nota.finalizada_em) : null} />
              <Info label="Cadastrada em" value={formatDateTime(nota.data_cadastro)} span />
              <Info label="Observações" value={nota.observacoes} span multiline />
            </dl>
          </div>
        </div>

        {/* Coluna direita: abas */}
        <div className="lg:col-span-3">
          <Tabs defaultValue="arquivo" className="space-y-3">
            <TabsList>
              <TabsTrigger value="arquivo"><FileText className="h-4 w-4 mr-1.5" />Arquivo</TabsTrigger>
              <TabsTrigger value="historico"><History className="h-4 w-4 mr-1.5" />Histórico</TabsTrigger>
              <TabsTrigger value="comentarios"><MessageSquare className="h-4 w-4 mr-1.5" />Comentários</TabsTrigger>
              <TabsTrigger value="anexos"><Paperclip className="h-4 w-4 mr-1.5" />Anexos</TabsTrigger>
            </TabsList>

            <TabsContent value="arquivo">
              <div className="rounded-xl border bg-card shadow-sm overflow-hidden">
                <div className="flex items-center justify-between px-5 py-3 border-b">
                  <h3 className="font-semibold text-sm">Pré-visualização</h3>
                  {signedUrl && (
                    <a href={signedUrl} target="_blank" rel="noreferrer" className="text-xs text-primary hover:underline inline-flex items-center gap-1">
                      Abrir em nova aba <ExternalLink className="h-3 w-3" />
                    </a>
                  )}
                </div>
                <div className="bg-muted/40 min-h-[500px] grid place-items-center">
                  {!nota.arquivo_url ? <p className="text-sm text-muted-foreground p-8 text-center">Nenhum arquivo anexado.</p>
                  : !signedUrl ? <p className="text-sm text-muted-foreground p-8">Carregando…</p>
                  : isImagePath(nota.nome_arquivo) ? <img src={signedUrl} alt={nota.nome_arquivo ?? "Nota"} className="max-h-[70vh] max-w-full object-contain" />
                  : <iframe src={signedUrl} title="Pré-visualização" className="w-full h-[70vh] bg-white" />}
                </div>
              </div>
            </TabsContent>

            <TabsContent value="historico"><HistoricoTab notaId={nota.id} /></TabsContent>
            <TabsContent value="comentarios"><ComentariosTab notaId={nota.id} /></TabsContent>
            <TabsContent value="anexos"><AnexosTab notaId={nota.id} /></TabsContent>
          </Tabs>
        </div>
      </div>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir nota fiscal?</AlertDialogTitle>
            <AlertDialogDescription>Esta ação não pode ser desfeita.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} disabled={deleting} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              {deleting ? "Excluindo…" : "Excluir"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function Info({ label, value, span, multiline }: { label: string; value: string | number | null | undefined; span?: boolean; multiline?: boolean }) {
  return (
    <div className={span ? "col-span-2" : ""}>
      <dt className="text-[11px] uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className={`font-medium mt-0.5 ${multiline ? "whitespace-pre-wrap" : "truncate"}`}>{value == null || value === "" ? "—" : value}</dd>
    </div>
  );
}

/* ============ HISTÓRICO ============ */
function HistoricoTab({ notaId }: { notaId: string }) {
  const { data = [], isLoading } = useQuery({
    queryKey: ["nota-historico", notaId],
    queryFn: async () => {
      const { data, error } = await supabase.from("nota_historico").select("*").eq("nota_id", notaId).order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as NotaHistorico[];
    },
  });
  return (
    <div className="rounded-xl border bg-card p-5 shadow-sm">
      <h3 className="font-semibold text-sm mb-4">Histórico de Alterações</h3>
      {isLoading ? <p className="text-sm text-muted-foreground">Carregando…</p>
      : data.length === 0 ? <p className="text-sm text-muted-foreground">Nenhuma alteração registrada.</p>
      : (
        <ol className="relative border-l border-border ml-2 space-y-4">
          {data.map((h) => (
            <li key={h.id} className="ml-4">
              <span className="absolute -left-1.5 mt-1.5 h-3 w-3 rounded-full bg-primary" />
              <div className="flex items-baseline justify-between gap-3">
                <div className="text-sm font-medium">
                  {h.acao === "criacao" ? "Nota criada" : `Alteração em ${labelCampo(h.campo)}`}
                </div>
                <time className="text-[11px] text-muted-foreground whitespace-nowrap">{formatDateTime(h.created_at)}</time>
              </div>
              {h.acao !== "criacao" && (
                <p className="text-xs text-muted-foreground mt-1">
                  <span className="line-through">{h.valor_anterior || "—"}</span> → <span className="font-medium text-foreground">{h.valor_novo || "—"}</span>
                </p>
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
function labelCampo(c: string | null): string {
  const map: Record<string, string> = {
    status: "Status", prioridade: "Prioridade", responsavel: "Responsável",
    motivo_devolucao: "Motivo", categoria_devolucao: "Categoria",
    valor_nota: "Valor", prazo: "Prazo", fornecedor: "Fornecedor",
  };
  return c ? map[c] ?? c : "—";
}

/* ============ COMENTÁRIOS ============ */
function ComentariosTab({ notaId }: { notaId: string }) {
  const qc = useQueryClient();
  const [texto, setTexto] = useState("");
  const [sending, setSending] = useState(false);
  const { data = [] } = useQuery({
    queryKey: ["nota-comentarios", notaId],
    queryFn: async () => {
      const { data, error } = await supabase.from("nota_comentarios").select("*").eq("nota_id", notaId).order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as NotaComentario[];
    },
  });
  const enviar = async () => {
    if (!texto.trim()) return;
    setSending(true);
    try {
      const { data: userData } = await supabase.auth.getUser();
      const userId = userData.user?.id;
      if (!userId) throw new Error("Sessão expirada");
      const { error } = await supabase.from("nota_comentarios").insert({ nota_id: notaId, criado_por: userId, texto: texto.trim() });
      if (error) throw error;
      setTexto("");
      qc.invalidateQueries({ queryKey: ["nota-comentarios", notaId] });
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Erro");
    } finally { setSending(false); }
  };
  return (
    <div className="rounded-xl border bg-card p-5 shadow-sm space-y-4">
      <h3 className="font-semibold text-sm">Comentários internos</h3>
      <div className="space-y-2">
        <Textarea value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Adicionar comentário…" rows={3} />
        <div className="flex justify-end">
          <Button size="sm" onClick={enviar} disabled={sending || !texto.trim()}>
            {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : "Comentar"}
          </Button>
        </div>
      </div>
      {data.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum comentário.</p>
      : (
        <ul className="space-y-3">
          {data.map((c) => (
            <li key={c.id} className="rounded-lg border bg-muted/30 p-3">
              <div className="text-[11px] text-muted-foreground mb-1">{formatDateTime(c.created_at)}</div>
              <p className="text-sm whitespace-pre-wrap">{c.texto}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ============ ANEXOS ============ */
function AnexosTab({ notaId }: { notaId: string }) {
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const { data = [] } = useQuery({
    queryKey: ["nota-anexos", notaId],
    queryFn: async () => {
      const { data, error } = await supabase.from("nota_anexos").select("*").eq("nota_id", notaId).order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as NotaAnexo[];
    },
  });

  const enviar = async (file: File | null) => {
    if (!file) return;
    const err = validateFile(file);
    if (err) { toast.error(err); return; }
    setUploading(true);
    try {
      const { data: userData } = await supabase.auth.getUser();
      const userId = userData.user?.id;
      if (!userId) throw new Error("Sessão expirada");
      const up = await uploadArquivo(userId, file);
      const { error } = await supabase.from("nota_anexos").insert({
        nota_id: notaId, criado_por: userId, nome: up.nome, path: up.path, tipo: file.type, tamanho: file.size,
      });
      if (error) throw error;
      toast.success("Anexo adicionado");
      qc.invalidateQueries({ queryKey: ["nota-anexos", notaId] });
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Erro");
    } finally { setUploading(false); }
  };

  const excluir = async (a: NotaAnexo) => {
    try {
      await supabase.storage.from(BUCKET).remove([a.path]);
      const { error } = await supabase.from("nota_anexos").delete().eq("id", a.id);
      if (error) throw error;
      qc.invalidateQueries({ queryKey: ["nota-anexos", notaId] });
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Erro");
    }
  };

  const baixar = async (a: NotaAnexo) => {
    try { await downloadArquivo(a.path, a.nome); } catch { toast.error("Falha"); }
  };

  return (
    <div className="rounded-xl border bg-card p-5 shadow-sm space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-sm">Anexos adicionais</h3>
        <Button size="sm" variant="outline" onClick={() => fileRef.current?.click()} disabled={uploading}>
          {uploading ? <Loader2 className="h-4 w-4 mr-1.5 animate-spin" /> : <Upload className="h-4 w-4 mr-1.5" />}
          Enviar arquivo
        </Button>
        <input ref={fileRef} type="file" accept={ACCEPTED_INPUT} className="hidden" onChange={(e) => enviar(e.target.files?.[0] ?? null)} />
      </div>
      {data.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum anexo adicional.</p>
      : (
        <ul className="divide-y">
          {data.map((a) => (
            <li key={a.id} className="flex items-center gap-3 py-2.5">
              <FileText className="h-4 w-4 text-primary shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium truncate">{a.nome}</div>
                <div className="text-[11px] text-muted-foreground">{formatDateTime(a.created_at)} • {((a.tamanho ?? 0) / 1024).toFixed(0)} KB</div>
              </div>
              <button onClick={() => baixar(a)} className="p-1.5 rounded text-muted-foreground hover:bg-accent hover:text-foreground" aria-label="Baixar"><Download className="h-4 w-4" /></button>
              <button onClick={() => excluir(a)} className="p-1.5 rounded text-destructive hover:bg-destructive/10" aria-label="Excluir"><X className="h-4 w-4" /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
