import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Search, Plus, Eye, Pencil, Trash2, Download, Copy, MoreHorizontal,
  FileSpreadsheet, FileDown, ArrowUp, ArrowDown, ArrowUpDown,
  ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, FileText, SlidersHorizontal,
} from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { StatusBadge, PrioridadeBadge } from "@/components/badges";
import {
  downloadArquivo, formatDate, formatMoney, removerArquivo,
  STATUS_OPTIONS, type Nota, type NotaStatus,
} from "@/lib/notas";
import { exportToExcel, exportToPDF } from "@/lib/exports";

export const Route = createFileRoute("/_authenticated/notas/")({
  head: () => ({
    meta: [
      { title: "Notas Fiscais — NotaFiscal ERP" },
      { name: "description", content: "Gerenciamento operacional de notas fiscais de devolução." },
    ],
  }),
  component: NotasList,
});

type SortKey = "data_emissao" | "fornecedor" | "numero_nota" | "valor_nota" | "status" | "prioridade" | "data_cadastro";

function NotasList() {
  const qc = useQueryClient();
  const [fornecedor, setFornecedor] = useState("");
  const [numero, setNumero] = useState("");
  const [motivo, setMotivo] = useState("");
  const [responsavel, setResponsavel] = useState("");
  const [status, setStatus] = useState<NotaStatus | "all">("all");
  const [valorMin, setValorMin] = useState("");
  const [valorMax, setValorMax] = useState("");
  const [de, setDe] = useState("");
  const [ate, setAte] = useState("");
  const [showFilters, setShowFilters] = useState(false);

  const [sortKey, setSortKey] = useState<SortKey>("data_emissao");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [toDelete, setToDelete] = useState<Nota | null>(null);
  const [deleting, setDeleting] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["notas", "all"],
    queryFn: async () => {
      const { data, error } = await supabase.from("notas_fiscais").select("*");
      if (error) throw error;
      return (data ?? []) as Nota[];
    },
  });

  const filtered = useMemo(() => {
    const s = fornecedor.trim().toLowerCase();
    const num = numero.trim().toLowerCase();
    const mot = motivo.trim().toLowerCase();
    const resp = responsavel.trim().toLowerCase();
    const vMin = valorMin ? Number(valorMin) : null;
    const vMax = valorMax ? Number(valorMax) : null;
    return (data ?? []).filter((n) => {
      if (s && !n.fornecedor.toLowerCase().includes(s)) return false;
      if (num && !(n.numero_nota ?? "").toLowerCase().includes(num)) return false;
      if (mot && !n.motivo_devolucao.toLowerCase().includes(mot)) return false;
      if (resp && !(n.responsavel ?? "").toLowerCase().includes(resp)) return false;
      if (status !== "all" && n.status !== status) return false;
      if (de && n.data_emissao < de) return false;
      if (ate && n.data_emissao > ate) return false;
      if (vMin != null && Number(n.valor_nota ?? 0) < vMin) return false;
      if (vMax != null && Number(n.valor_nota ?? 0) > vMax) return false;
      return true;
    });
  }, [data, fornecedor, numero, motivo, responsavel, status, valorMin, valorMax, de, ate]);

  const sorted = useMemo(() => {
    const list = [...filtered];
    list.sort((a, b) => {
      const av = a[sortKey], bv = b[sortKey];
      const na = av == null, nb = bv == null;
      if (na && nb) return 0;
      if (na) return 1;
      if (nb) return -1;
      const cmp = typeof av === "number" && typeof bv === "number"
        ? av - bv
        : String(av).localeCompare(String(bv), "pt-BR");
      return sortDir === "asc" ? cmp : -cmp;
    });
    return list;
  }, [filtered, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const paginated = sorted.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const clearFilters = () => {
    setFornecedor(""); setNumero(""); setMotivo(""); setResponsavel(""); setStatus("all");
    setValorMin(""); setValorMax(""); setDe(""); setAte(""); setPage(1);
  };
  const activeCount = [fornecedor, numero, motivo, responsavel, valorMin, valorMax, de, ate].filter(Boolean).length + (status !== "all" ? 1 : 0);

  const toggleSort = (k: SortKey) => {
    if (sortKey === k) setSortDir(sortDir === "asc" ? "desc" : "asc");
    else { setSortKey(k); setSortDir("asc"); }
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
    } finally { setDeleting(false); }
  };

  const handleDownload = async (n: Nota) => {
    if (!n.arquivo_url || !n.nome_arquivo) { toast.error("Sem arquivo."); return; }
    try { await downloadArquivo(n.arquivo_url, n.nome_arquivo); }
    catch { toast.error("Falha ao baixar"); }
  };

  const handleDuplicate = async (n: Nota) => {
    try {
      const { data: userData } = await supabase.auth.getUser();
      const userId = userData.user?.id;
      if (!userId) throw new Error("Sessão expirada");
      const { id: _id, data_cadastro: _dc, updated_at: _u, finalizada_em: _f, arquivo_url: _a, nome_arquivo: _na, ...rest } = n;
      void _id; void _dc; void _u; void _f; void _a; void _na;
      const { error } = await supabase.from("notas_fiscais").insert({
        ...rest,
        criado_por: userId,
        status: "cadastrada",
        numero_nota: n.numero_nota ? `${n.numero_nota}-copia` : null,
      });
      if (error) throw error;
      toast.success("Nota duplicada");
      qc.invalidateQueries({ queryKey: ["notas"] });
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : "Erro ao duplicar");
    }
  };

  return (
    <div className="space-y-5">
      <header className="flex items-start justify-between gap-3 flex-wrap">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Notas Fiscais</h1>
          <p className="text-sm text-muted-foreground mt-1">
            {sorted.length} {sorted.length === 1 ? "registro" : "registros"}{activeCount ? ` • ${activeCount} filtros ativos` : ""}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => exportToExcel(sorted)} disabled={sorted.length === 0}>
            <FileSpreadsheet className="h-4 w-4 mr-1.5" /><span className="hidden sm:inline">Excel</span>
          </Button>
          <Button variant="outline" size="sm" onClick={() => exportToPDF(sorted)} disabled={sorted.length === 0}>
            <FileDown className="h-4 w-4 mr-1.5" /><span className="hidden sm:inline">PDF</span>
          </Button>
          <Button asChild size="sm">
            <Link to="/notas/nova"><Plus className="h-4 w-4 mr-1.5" /> Nova</Link>
          </Button>
        </div>
      </header>

      {/* Filtros */}
      <Collapsible open={showFilters} onOpenChange={setShowFilters} className="rounded-xl border bg-card shadow-sm">
        <div className="flex items-center gap-3 p-4">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
            <Input className="pl-9" placeholder="Buscar fornecedor..." value={fornecedor} onChange={(e) => { setFornecedor(e.target.value); setPage(1); }} />
          </div>
          <Select value={status} onValueChange={(v) => { setStatus(v as NotaStatus | "all"); setPage(1); }}>
            <SelectTrigger className="w-[200px]"><SelectValue placeholder="Todos os status" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os status</SelectItem>
              {STATUS_OPTIONS.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}
            </SelectContent>
          </Select>
          <CollapsibleTrigger asChild>
            <Button variant="outline" size="sm">
              <SlidersHorizontal className="h-4 w-4 mr-1.5" />
              Filtros avançados {activeCount > 0 && <span className="ml-1.5 rounded-full bg-primary text-primary-foreground text-[10px] px-1.5 h-4 grid place-items-center">{activeCount}</span>}
            </Button>
          </CollapsibleTrigger>
        </div>
        <CollapsibleContent>
          <div className="border-t p-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Número da NF"><Input value={numero} onChange={(e) => { setNumero(e.target.value); setPage(1); }} /></Field>
            <Field label="Motivo"><Input value={motivo} onChange={(e) => { setMotivo(e.target.value); setPage(1); }} /></Field>
            <Field label="Responsável"><Input value={responsavel} onChange={(e) => { setResponsavel(e.target.value); setPage(1); }} /></Field>
            <div />
            <Field label="Valor mínimo"><Input type="number" value={valorMin} onChange={(e) => { setValorMin(e.target.value); setPage(1); }} /></Field>
            <Field label="Valor máximo"><Input type="number" value={valorMax} onChange={(e) => { setValorMax(e.target.value); setPage(1); }} /></Field>
            <Field label="Período — de"><Input type="date" value={de} onChange={(e) => { setDe(e.target.value); setPage(1); }} /></Field>
            <Field label="Período — até"><Input type="date" value={ate} onChange={(e) => { setAte(e.target.value); setPage(1); }} /></Field>
            {activeCount > 0 && (
              <div className="sm:col-span-2 lg:col-span-4">
                <Button variant="ghost" size="sm" onClick={clearFilters}>Limpar filtros</Button>
              </div>
            )}
          </div>
        </CollapsibleContent>
      </Collapsible>

      {/* Tabela */}
      <div className="rounded-xl border bg-card shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
              <tr>
                <SortTh label="Fornecedor" active={sortKey==="fornecedor"} dir={sortDir} onClick={() => toggleSort("fornecedor")} />
                <SortTh label="NF" active={sortKey==="numero_nota"} dir={sortDir} onClick={() => toggleSort("numero_nota")} />
                <SortTh label="Emissão" active={sortKey==="data_emissao"} dir={sortDir} onClick={() => toggleSort("data_emissao")} />
                <SortTh label="Valor" align="right" active={sortKey==="valor_nota"} dir={sortDir} onClick={() => toggleSort("valor_nota")} />
                <SortTh label="Status" active={sortKey==="status"} dir={sortDir} onClick={() => toggleSort("status")} />
                <SortTh label="Prioridade" active={sortKey==="prioridade"} dir={sortDir} onClick={() => toggleSort("prioridade")} />
                <th className="text-left px-3 py-3 font-semibold">Responsável</th>
                <th className="text-right px-4 py-3 font-semibold">Ações</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan={8} className="px-4 py-12 text-center text-muted-foreground">Carregando…</td></tr>
              ) : paginated.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-16 text-center">
                    <FileText className="h-8 w-8 mx-auto text-muted-foreground mb-2" />
                    <p className="text-muted-foreground">Nenhuma nota encontrada. <Link to="/notas/nova" className="text-primary font-medium hover:underline">Cadastrar nova</Link></p>
                  </td>
                </tr>
              ) : (
                paginated.map((n) => (
                  <tr key={n.id} className="border-t hover:bg-accent/30 transition-colors">
                    <td className="px-4 py-3 font-medium max-w-[220px]">
                      <Link to="/notas/$id" params={{ id: n.id }} className="hover:text-primary truncate block">{n.fornecedor}</Link>
                      {n.empresa && <div className="text-[11px] text-muted-foreground truncate">{n.empresa}{n.filial ? ` • ${n.filial}` : ""}</div>}
                    </td>
                    <td className="px-3 py-3 text-muted-foreground whitespace-nowrap tabular-nums">
                      {n.numero_nota ?? "—"}{n.serie ? <span className="text-[10px] ml-1">/{n.serie}</span> : null}
                    </td>
                    <td className="px-3 py-3 text-muted-foreground whitespace-nowrap">{formatDate(n.data_emissao)}</td>
                    <td className="px-3 py-3 text-right whitespace-nowrap tabular-nums font-medium">{formatMoney(n.valor_nota)}</td>
                    <td className="px-3 py-3"><StatusBadge status={n.status} /></td>
                    <td className="px-3 py-3"><PrioridadeBadge prioridade={n.prioridade} /></td>
                    <td className="px-3 py-3 text-muted-foreground truncate max-w-[140px]">{n.responsavel ?? "—"}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <button className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground" aria-label="Ações">
                              <MoreHorizontal className="h-4 w-4" />
                            </button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem asChild><Link to="/notas/$id" params={{ id: n.id }}><Eye className="h-4 w-4 mr-2" />Visualizar</Link></DropdownMenuItem>
                            <DropdownMenuItem asChild><Link to="/notas/$id/editar" params={{ id: n.id }}><Pencil className="h-4 w-4 mr-2" />Editar</Link></DropdownMenuItem>
                            {n.arquivo_url && <DropdownMenuItem onClick={() => handleDownload(n)}><Download className="h-4 w-4 mr-2" />Baixar arquivo</DropdownMenuItem>}
                            <DropdownMenuItem onClick={() => handleDuplicate(n)}><Copy className="h-4 w-4 mr-2" />Duplicar</DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={() => setToDelete(n)}>
                              <Trash2 className="h-4 w-4 mr-2" />Excluir
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {sorted.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t px-4 py-3 text-sm">
            <div className="flex items-center gap-3">
              <span className="text-muted-foreground">
                {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, sorted.length)} de {sorted.length}
              </span>
              <Select value={String(pageSize)} onValueChange={(v) => { setPageSize(Number(v)); setPage(1); }}>
                <SelectTrigger className="h-8 w-[80px]"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {[10, 25, 50, 100].map((s) => <SelectItem key={s} value={String(s)}>{s}</SelectItem>)}
                </SelectContent>
              </Select>
              <span className="text-muted-foreground">por página</span>
            </div>
            <div className="flex items-center gap-1">
              <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setPage(1)} disabled={currentPage === 1}><ChevronsLeft className="h-4 w-4" /></Button>
              <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={currentPage === 1}><ChevronLeft className="h-4 w-4" /></Button>
              <span className="px-3 text-muted-foreground">Página {currentPage} de {totalPages}</span>
              <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages}><ChevronRight className="h-4 w-4" /></Button>
              <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setPage(totalPages)} disabled={currentPage === totalPages}><ChevronsRight className="h-4 w-4" /></Button>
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

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="space-y-1"><Label className="text-xs">{label}</Label>{children}</div>;
}

function SortTh({ label, active, dir, onClick, align }: {
  label: string; active: boolean; dir: "asc" | "desc"; onClick: () => void; align?: "left" | "right";
}) {
  return (
    <th className={`px-3 py-3 font-semibold ${align === "right" ? "text-right" : "text-left"}`}>
      <button onClick={onClick} className={`inline-flex items-center gap-1 hover:text-foreground ${active ? "text-foreground" : ""}`}>
        {label}
        {active ? (dir === "asc" ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />) : <ArrowUpDown className="h-3 w-3 opacity-50" />}
      </button>
    </th>
  );
}
