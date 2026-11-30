import { pageHead } from "@/lib/page-head";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { STATUS_DEVOLUCAO_LABEL, emAtraso, type StatusDevolucao } from "@/lib/notas-devolucao";
import { StatusDevolucaoBadge } from "@/components/nota-ciclo";
import {
  Search,
  Plus,
  Eye,
  Pencil,
  Trash2,
  Download,
  FileSpreadsheet,
  FileDown,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  ChevronLeft,
  ChevronRight,
  FileText,
  FileImage,
  Camera,

} from "lucide-react";

import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
  matchesSearch,
  normalizeSearch,
  removerArquivo,
  type Nota,
} from "@/lib/notas";
import { exportToExcel, exportToPDF, exportNotasImagesToPDF } from "@/lib/exports";
import { Checkbox } from "@/components/ui/checkbox";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Skeleton } from "@/components/ui/skeleton";
import { NotaMobileItem } from "@/components/nota-mobile-item";

export const Route = createFileRoute("/_authenticated/notas/")({
  head: () => pageHead("Notas de devolução", "Consulte notas de devolução, filtre por andamento e exporte os registros do MamboDock."),
  component: NotasList,
});

const PAGE_SIZE = 10;

function NotasList() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [searchDebounced, setSearchDebounced] = useState("");
  const [numero, setNumero] = useState("");
  const [motivo, setMotivo] = useState("");
  const [dataEmissao, setDataEmissao] = useState("");
  const [de, setDe] = useState("");
  const [ate, setAte] = useState("");
  const [statusDev, setStatusDev] = useState<"" | "abertas" | "atraso" | StatusDevolucao>("");
  const agoraIso = useMemo(() => new Date().toISOString(), []);
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const [toDelete, setToDelete] = useState<Nota | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkPdfLoading, setBulkPdfLoading] = useState(false);
  const [bulkProgress, setBulkProgress] = useState<{ done: number; total: number } | null>(null);

  // Debounce da busca inteligente (evita filtragem em cada tecla)
  useEffect(() => {
    const t = setTimeout(() => setSearchDebounced(search), 200);
    return () => clearTimeout(t);
  }, [search]);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["notas", "all"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("notas_fiscais")
        .select("*")
        .order("data_emissao", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Nota[];
    },
  });

  const filtered = useMemo(() => {
    const num = normalizeSearch(numero);
    const mot = normalizeSearch(motivo);
    let list = (data ?? []).filter((n) => {
      // Busca inteligente: multi-campo, ignora acentos/caixa/espaços
      if (searchDebounced && !matchesSearch(n, searchDebounced)) return false;
      if (num && !normalizeSearch(n.numero_nota).includes(num)) return false;
      if (mot && !normalizeSearch(n.motivo_devolucao).includes(mot)) return false;
      if (dataEmissao && n.data_emissao !== dataEmissao) return false;
      if (de && n.data_emissao < de) return false;
      if (ate && n.data_emissao > ate) return false;
      const st = n.status_devolucao ?? "emitida";
      if (statusDev === "abertas" && (st === "concluida" || st === "cancelada")) return false;
      if (statusDev === "atraso" && !emAtraso(st, n.emitida_em ?? n.data_cadastro, agoraIso)) return false;
      if (statusDev && statusDev !== "abertas" && statusDev !== "atraso" && st !== statusDev) return false;
      return true;
    });
    list = [...list].sort((a, b) => {
      const cmp = a.data_emissao.localeCompare(b.data_emissao);
      return sortDir === "asc" ? cmp : -cmp;
    });
    return list;
  }, [data, searchDebounced, numero, motivo, dataEmissao, de, ate, sortDir, statusDev, agoraIso]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginated = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const clearFilters = () => {
    setSearch("");
    setNumero("");
    setMotivo("");
    setDataEmissao("");
    setDe("");
    setAte("");
    setStatusDev("");
    setPage(1);
  };

  const handleDelete = async () => {
    if (!toDelete) return;
    setDeleting(true);
    try {
      if (toDelete.arquivo_url) await removerArquivo(toDelete.arquivo_url);
      const { error } = await supabase.from("notas_fiscais").delete().eq("id", toDelete.id);
      if (error) throw error;
      toast.success("Nota excluída com sucesso");
      qc.invalidateQueries({ queryKey: ["notas"] });
      setToDelete(null);
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Erro ao excluir");
    } finally {
      setDeleting(false);
    }
  };

  const handleDownload = async (n: Nota) => {
    if (!n.arquivo_url || !n.nome_arquivo) {
      toast.error("Esta nota não possui arquivo.");
      return;
    }
    try {
      await downloadArquivo(n.arquivo_url, n.nome_arquivo);
    } catch {
      toast.error("Falha ao baixar arquivo");
    }
  };

  const toggleOne = (id: string, checked: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const allPageChecked = paginated.length > 0 && paginated.every((n) => selected.has(n.id));
  const toggleAllPage = (checked: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev);
      paginated.forEach((n) => {
        if (checked) next.add(n.id);
        else next.delete(n.id);
      });
      return next;
    });
  };

  const clearSelection = () => setSelected(new Set());

  const handleBulkImagesPdf = async () => {
    const chosen = filtered.filter((n) => selected.has(n.id));
    if (chosen.length === 0) return;
    setBulkPdfLoading(true);
    setBulkProgress({ done: 0, total: chosen.length });
    try {
      const result = await exportNotasImagesToPDF(chosen, (done, total) =>
        setBulkProgress({ done, total }),
      );
      if (result.incluidas === 0) {
        toast.error("Nenhuma imagem disponível nas notas selecionadas.");
      } else {
        const partes = [`${result.incluidas} imagem(ns) incluída(s)`];
        if (result.ignoradasPDF) partes.push(`${result.ignoradasPDF} PDF ignorado(s)`);
        if (result.ignoradasSemArquivo) partes.push(`${result.ignoradasSemArquivo} sem arquivo`);
        if (result.falhas) partes.push(`${result.falhas} falha(s)`);
        toast.success(`PDF gerado — ${partes.join(", ")}.`);
      }
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Falha ao gerar PDF");
    } finally {
      setBulkPdfLoading(false);
      setBulkProgress(null);
    }
  };

  return (
    <div className="space-y-6">
      <header className="grid gap-4 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight truncate">Notas de devolução</h1>
          <p className="text-sm text-muted-foreground mt-1">
            {filtered.length} {filtered.length === 1 ? "registro" : "registros"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            variant="outline"
            size="sm"
            aria-label="Exportar Excel"
            title="Exportar Excel"
            onClick={() => exportToExcel(filtered)}
            disabled={filtered.length === 0}
          >
            <FileSpreadsheet className="h-4 w-4 mr-1.5" />
            <span className="hidden sm:inline">Excel</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            aria-label="Exportar PDF"
            title="Exportar PDF"
            onClick={() => exportToPDF(filtered)}
            disabled={filtered.length === 0}
          >
            <FileDown className="h-4 w-4 mr-1.5" />
            <span className="hidden sm:inline">PDF</span>
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link to="/notas/lote" aria-label="Importar por foto" title="Importar por foto">
              <Camera className="h-4 w-4 mr-1.5" />
              <span className="hidden sm:inline">Por foto</span>
            </Link>
          </Button>
          <Button asChild size="sm">
            <Link to="/notas/nova">
              <Plus className="h-4 w-4 mr-1.5" /> Registrar nota
            </Link>
          </Button>

        </div>
      </header>

      <div className="grid grid-cols-1 gap-5 border-y py-5 sm:grid-cols-3">
        <div><p className="text-xs text-muted-foreground">Notas em aberto</p><p className="kpi-value mt-2 text-3xl">{isLoading ? "—" : (data ?? []).filter((n) => !["concluida", "cancelada"].includes(n.status_devolucao ?? "emitida")).length}</p></div>
        <div><p className="text-xs text-muted-foreground">Em atraso · sem crédito</p><p className="kpi-value mt-2 text-3xl text-warning">{isLoading ? "—" : (data ?? []).filter((n) => emAtraso(n.status_devolucao ?? "emitida", n.emitida_em ?? n.data_cadastro, agoraIso)).length}</p></div>
        <div><p className="text-xs text-muted-foreground">Valor das notas filtradas</p><p className="kpi-value mt-2 break-words text-3xl">{isLoading ? "—" : filtered.reduce((total, n) => total + (n.valor_nota ?? 0), 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</p></div>
      </div>
      <ToggleGroup type="single" value={statusDev || "todas"} onValueChange={(v) => { if (!v) return; setStatusDev(v === "todas" ? "" : v as typeof statusDev); setPage(1); }} className="justify-start gap-2 overflow-x-auto pb-1" aria-label="Filtrar andamento">
        <ToggleGroupItem value="todas" className="shrink-0 border px-4 text-xs data-[state=on]:bg-foreground data-[state=on]:text-background">Todas</ToggleGroupItem>
        <ToggleGroupItem value="abertas" className="shrink-0 border px-4 text-xs">Em aberto</ToggleGroupItem>
        <ToggleGroupItem value="atraso" className="shrink-0 border px-4 text-xs">Em atraso</ToggleGroupItem>
        <ToggleGroupItem value="concluida" className="shrink-0 border px-4 text-xs">Concluídas</ToggleGroupItem>
      </ToggleGroup>
      <div className="border-y py-5">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div className="relative sm:col-span-2 lg:col-span-1">
            <Label className="text-xs">Busca</Label>
            <Search className="absolute left-3 top-[34px] h-4 w-4 text-muted-foreground pointer-events-none" />
            <Input
              className="pl-9"
              placeholder="Fornecedor, nº, motivo, observação, arquivo..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <div>
            <Label htmlFor="filtro-andamento" className="text-xs">Andamento</Label>
            <select id="filtro-andamento" value={statusDev} onChange={(e) => { setStatusDev(e.target.value as typeof statusDev); setPage(1); }} className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm">
              <option value="">Todas</option>
              <option value="abertas">Em aberto</option>
              <option value="atraso">Em atraso (sem crédito)</option>
              {(Object.keys(STATUS_DEVOLUCAO_LABEL) as StatusDevolucao[]).map((k) => <option key={k} value={k}>{STATUS_DEVOLUCAO_LABEL[k]}</option>)}
            </select>
          </div>
          <div>
            <Label className="text-xs">Número da nota</Label>
            <Input value={numero} onChange={(e) => { setNumero(e.target.value); setPage(1); }} placeholder="Ex: 12345" />
          </div>
          <div>
            <Label className="text-xs">Motivo</Label>
            <Input value={motivo} onChange={(e) => { setMotivo(e.target.value); setPage(1); }} placeholder="Ex: avaria" />
          </div>
          <div>
            <Label className="text-xs">Data de emissão</Label>
            <Input type="date" value={dataEmissao} onChange={(e) => { setDataEmissao(e.target.value); setPage(1); }} />
          </div>
          <div>
            <Label className="text-xs">Período — de</Label>
            <Input type="date" value={de} onChange={(e) => { setDe(e.target.value); setPage(1); }} />
          </div>
          <div>
            <Label className="text-xs">Período — até</Label>
            <Input type="date" value={ate} onChange={(e) => { setAte(e.target.value); setPage(1); }} />
          </div>
        </div>
        {(search || numero || motivo || dataEmissao || de || ate || statusDev) && (
          <div className="mt-3">
            <Button variant="ghost" size="sm" onClick={clearFilters}>
              Limpar filtros
            </Button>
          </div>
        )}
      </div>

      {selected.size > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-primary/5 px-4 py-3 shadow-sm">
          <div className="text-sm">
            <strong>{selected.size}</strong> nota(s) selecionada(s)
            {bulkProgress && bulkPdfLoading && (
              <span className="ml-2 text-muted-foreground">
                — processando {bulkProgress.done}/{bulkProgress.total}…
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" onClick={handleBulkImagesPdf} disabled={bulkPdfLoading}>
              <FileImage className="h-4 w-4 mr-1.5" />
              {bulkPdfLoading ? "Gerando PDF…" : "Baixar imagens em PDF"}
            </Button>
            <Button size="sm" variant="ghost" onClick={clearSelection} disabled={bulkPdfLoading}>
              Limpar seleção
            </Button>
          </div>
        </div>
      )}

      {error && <div role="alert" className="flex flex-wrap items-center justify-between gap-3 border-l-2 border-destructive bg-destructive/5 p-4"><p className="text-sm">Não foi possível carregar as notas.</p><Button variant="outline" onClick={() => refetch()}>Tentar novamente</Button></div>}
      <div className="overflow-hidden rounded-lg border bg-card">
        <ul className="md:hidden" aria-label="Notas de devolução">{isLoading ? <li className="space-y-3 p-4"><Skeleton className="h-28" /><Skeleton className="h-28" /></li> : paginated.length === 0 ? <li className="p-8 text-center text-sm text-muted-foreground">Nenhuma nota encontrada.</li> : paginated.map((n) => <NotaMobileItem key={n.id} nota={n} selected={selected.has(n.id)} onSelect={(checked) => toggleOne(n.id, checked)} onDownload={() => handleDownload(n)} agora={agoraIso} />)}</ul>
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-3 py-3 w-10">
                  <Checkbox
                    checked={allPageChecked}
                    onCheckedChange={(v) => toggleAllPage(!!v)}
                    aria-label="Selecionar todos da página"
                  />
                </th>
                <th className="text-left px-4 py-3 font-semibold">Fornecedor</th>
                <th className="text-left px-4 py-3 font-semibold">Andamento</th>
                <th className="text-left px-4 py-3 font-semibold">
                  <button
                    onClick={() => setSortDir(sortDir === "asc" ? "desc" : "asc")}
                    className="inline-flex items-center gap-1 hover:text-foreground"
                  >
                    Emissão
                    {sortDir === "asc" ? <ArrowUp className="h-3 w-3" /> : sortDir === "desc" ? <ArrowDown className="h-3 w-3" /> : <ArrowUpDown className="h-3 w-3" />}
                  </button>
                </th>
                <th className="text-right px-4 py-3 font-semibold">Valor</th>
                <th className="text-left px-4 py-3 font-semibold">Motivo</th>
                <th className="text-left px-4 py-3 font-semibold">Arquivo</th>
                <th className="text-left px-4 py-3 font-semibold">Cadastro</th>
                <th className="text-right px-4 py-3 font-semibold">Ações</th>
              </tr>
            </thead>

            <tbody>
              {isLoading ? (
                <tr><td colSpan={9} className="px-4 py-12 text-center text-muted-foreground">Carregando…</td></tr>
              ) : paginated.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-16 text-center">
                    <FileText className="h-8 w-8 mx-auto text-muted-foreground mb-2" />
                    <p className="text-muted-foreground">
                      Nenhuma nota encontrada.{" "}
                      <Link to="/notas/nova" className="text-primary font-medium hover:underline">
                        Cadastrar nova
                      </Link>
                    </p>
                  </td>
                </tr>
              ) : (
                paginated.map((n) => (
                  <tr key={n.id} className={`border-t hover:bg-accent/30 transition-colors ${selected.has(n.id) ? "bg-primary/5" : ""}`}>
                    <td className="px-3 py-3">
                      <Checkbox
                        checked={selected.has(n.id)}
                        onCheckedChange={(v) => toggleOne(n.id, !!v)}
                        aria-label={`Selecionar nota ${n.fornecedor}`}
                      />
                    </td>
                    <td className="px-4 py-3 font-medium"><div className="min-w-44 max-w-64 break-words">{n.fornecedor}</div><p className="mt-1 text-xs font-normal text-muted-foreground">NF {n.numero_nota ?? "s/n"}</p></td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <StatusDevolucaoBadge status={n.status_devolucao ?? "emitida"} atraso={emAtraso(n.status_devolucao ?? "emitida", n.emitida_em ?? n.data_cadastro, agoraIso)} />
                    </td>
                    <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">{formatDate(n.data_emissao)}</td>
                    <td className="px-4 py-3 text-right font-semibold whitespace-nowrap tabular-nums">{n.valor_nota?.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }) ?? "—"}</td>
                    <td className="px-4 py-3 text-muted-foreground max-w-xs">
                      <div className="truncate">{n.motivo_devolucao}</div>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground max-w-[180px]">
                      <div className="truncate">{n.nome_arquivo ?? "—"}</div>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">{formatDateTime(n.data_cadastro)}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <Link to="/notas/$id" params={{ id: n.id }} className={iconCls()} title="Visualizar" aria-label="Visualizar">
                          <Eye className="h-4 w-4" />
                        </Link>
                        <Link to="/notas/$id/editar" params={{ id: n.id }} className={iconCls()} title="Editar" aria-label="Editar">
                          <Pencil className="h-4 w-4" />
                        </Link>
                        {n.arquivo_url && (
                          <Button type="button" variant="ghost" size="icon" onClick={() => handleDownload(n)} className={iconCls()} title="Baixar arquivo" aria-label="Baixar">
                            <Download className="h-4 w-4" />
                          </Button>
                        )}
                        <Button type="button" variant="ghost" size="icon" onClick={() => setToDelete(n)} className={iconCls(true)} title="Excluir" aria-label="Excluir">
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {filtered.length > 0 && (
          <div className="flex items-center justify-between gap-3 border-t px-4 py-3 text-sm">
            <span className="text-muted-foreground">
              Página {currentPage} de {totalPages}
            </span>
            <div className="flex items-center gap-1">
              <Button variant="outline" size="sm" aria-label="Página anterior" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={currentPage === 1}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button variant="outline" size="sm" aria-label="Próxima página" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages}>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
      </div>

      <AlertDialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir nota fiscal?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação não pode ser desfeita. A nota de <strong>{toDelete?.fornecedor}</strong> e seu arquivo serão removidos permanentemente.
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

function iconCls(destructive = false) {
  return `inline-flex h-10 w-10 items-center justify-center rounded-md border border-transparent transition-colors ${
    destructive
      ? "text-destructive hover:bg-destructive/10"
      : "text-muted-foreground hover:bg-accent hover:text-foreground"
  }`;
}
