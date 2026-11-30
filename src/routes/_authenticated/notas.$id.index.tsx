import { pageHead } from "@/lib/page-head";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Download, Pencil, Trash2, FileText, ExternalLink, Receipt, AlertCircle, CheckCircle2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  downloadArquivo,
  formatDate,
  formatDateTime,
  getSignedUrl,
  isImagePath,
  removerArquivo,
  type Nota,
} from "@/lib/notas";
import { NotaCiclo } from "@/components/nota-ciclo";

export const Route = createFileRoute("/_authenticated/notas/$id/")({
  head: () => pageHead("Detalhes da nota", "Consulte o arquivo, o andamento e os canhotos de uma nota de devolução no MamboDock."),
  component: NotaView,
});

function NotaView() {
  const { id } = Route.useParams();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [signedUrl, setSignedUrl] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const { data: nota, isLoading, error } = useQuery({
    queryKey: ["notas", id],
    queryFn: async () => {
      const { data, error } = await supabase.from("notas_fiscais").select("*").eq("id", id).maybeSingle();
      if (error) throw error;
      return data as Nota | null;
    },
  });

  const { data: canhotos = [] } = useQuery({
    queryKey: ["canhotos", "byNota", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("canhotos_retidos")
        .select("id, numero_nota, data_retencao, devolucao_pendente, pagamento_pendente, valor, status, observacoes, resolvido_em")
        .eq("nota_id", id)
        .order("data_retencao", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  useEffect(() => {
    if (nota?.arquivo_url) {
      getSignedUrl(nota.arquivo_url, 3600).then(setSignedUrl);
    }
  }, [nota?.arquivo_url]);

  const handleDownload = async () => {
    if (!nota?.arquivo_url || !nota.nome_arquivo) return;
    try {
      await downloadArquivo(nota.arquivo_url, nota.nome_arquivo);
    } catch {
      toast.error("Falha ao baixar arquivo");
    }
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
    } finally {
      setDeleting(false);
    }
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
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button asChild variant="ghost" size="sm">
          <Link to="/notas"><ArrowLeft className="h-4 w-4 mr-1.5" />Voltar</Link>
        </Button>
        <div className="flex items-center gap-2">
          {nota.arquivo_url && (
            <Button variant="outline" size="sm" onClick={handleDownload}>
              <Download className="h-4 w-4 mr-1.5" />Baixar
            </Button>
          )}
          <Button asChild variant="outline" size="sm">
            <Link to="/notas/$id/editar" params={{ id: nota.id }}>
              <Pencil className="h-4 w-4 mr-1.5" />Editar
            </Link>
          </Button>
          <Button variant="outline" size="sm" onClick={() => setConfirmDelete(true)} className="text-destructive hover:text-destructive">
            <Trash2 className="h-4 w-4 mr-1.5" />Excluir
          </Button>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <div className="lg:col-span-2 space-y-4">
          <NotaCiclo notaId={nota.id} />
          <div className="rounded-xl border bg-card p-6 shadow-sm">
            <div className="flex items-start gap-3 mb-5">
              <div className="grid h-11 w-11 place-items-center rounded-lg bg-primary/10 text-primary shrink-0">
                <FileText className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs uppercase tracking-wide text-muted-foreground">Fornecedor</div>
                <div className="text-lg font-bold truncate">{nota.fornecedor}</div>
              </div>
            </div>

            <dl className="space-y-4 text-sm">
              <Field label="Número da nota" value={nota.numero_nota || "—"} />
              <Field label="Data de emissão" value={formatDate(nota.data_emissao)} />
              <Field label="Motivo da devolução" value={nota.motivo_devolucao} />
              <Field label="Observações" value={nota.observacoes || "—"} multiline />
              <Field label="Arquivo" value={nota.nome_arquivo || "Sem arquivo"} />
              <Field label="Data de cadastro" value={formatDateTime(nota.data_cadastro)} />
            </dl>
          </div>

          <div className="rounded-xl border bg-card p-6 shadow-sm">
            <div className="flex items-center gap-2 mb-4">
              <Receipt className="h-4 w-4 text-primary" />
              <h3 className="font-semibold text-sm">Canhotos vinculados</h3>
              <span className="ml-auto text-xs text-muted-foreground">{canhotos.length}</span>
            </div>
            {canhotos.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Nenhum canhoto vinculado a esta nota.
              </p>
            ) : (
              <ul className="space-y-3">
                {canhotos.map((c) => (
                  <li key={c.id} className="rounded-lg border p-3 text-sm space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-xs text-muted-foreground">
                        Retido em {formatDate(c.data_retencao)}
                        {c.resolvido_em && ` • resolvido em ${formatDate(c.resolvido_em)}`}
                      </div>
                      {c.status === "pendente" ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-warning">
                          <AlertCircle className="h-3 w-3" /> Pendente
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-success">
                          <CheckCircle2 className="h-3 w-3" /> Resolvido
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {c.devolucao_pendente && (
                        <Badge variant="secondary" className="text-[10px]">Devolução pendente</Badge>
                      )}
                      {c.pagamento_pendente && (
                        <Badge variant="secondary" className="text-[10px]">Pagamento pendente</Badge>
                      )}
                      {c.valor != null && (
                        <Badge variant="outline" className="text-[10px]">
                          {Number(c.valor).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}
                        </Badge>
                      )}
                    </div>
                    {c.observacoes && (
                      <p className="text-xs text-muted-foreground whitespace-pre-wrap">{c.observacoes}</p>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <div className="mt-4">
              <Link to="/canhotos" className="text-xs text-primary hover:underline inline-flex items-center gap-1">
                Gerenciar canhotos <ExternalLink className="h-3 w-3" />
              </Link>
            </div>
          </div>
        </div>

        <div className="lg:col-span-3">
          <div className="rounded-xl border bg-card shadow-sm overflow-hidden">
            <div className="flex items-center justify-between px-5 py-3 border-b">
              <h3 className="font-semibold text-sm">Pré-visualização</h3>
              {signedUrl && (
                <a href={signedUrl} target="_blank" rel="noreferrer" className="text-xs text-primary hover:underline inline-flex items-center gap-1">
                  Abrir em nova aba <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>
            <div className="bg-muted/40 min-h-[420px] grid place-items-center">
              {!nota.arquivo_url ? (
                <p className="text-sm text-muted-foreground p-8 text-center">Nenhum arquivo anexado a esta nota.</p>
              ) : !signedUrl ? (
                <p className="text-sm text-muted-foreground p-8">Carregando pré-visualização…</p>
              ) : isImagePath(nota.nome_arquivo) ? (
                <img src={signedUrl} alt={`Visualização da nota fiscal ${nota.numero_nota ?? nota.nome_arquivo ?? ""}`.trim()} className="max-h-[70vh] max-w-full object-contain" />
              ) : (
                <iframe src={signedUrl} title="Pré-visualização" className="w-full h-[70vh] bg-white" />
              )}
            </div>
          </div>
        </div>
      </div>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir nota fiscal?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação não pode ser desfeita. A nota e seu arquivo serão removidos permanentemente.
            </AlertDialogDescription>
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

function Field({ label, value, multiline }: { label: string; value: string; multiline?: boolean }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className={`mt-1 font-medium ${multiline ? "whitespace-pre-wrap" : ""}`}>{value}</dd>
    </div>
  );
}
