import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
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
  removerArquivo,
  type Nota,
} from "@/lib/notas";
import { exportToExcel, exportToPDF } from "@/lib/exports";

export const Route = createFileRoute("/_authenticated/notas/")({
  head: () => ({
    meta: [
      { title: "Notas Fiscais — NotaFiscal" },
      { name: "description", content: "Lista de notas fiscais de devolução com pesquisa, filtros e exportação." },
    ],
  }),
  component: NotasList,
});

const PAGE_SIZE = 10;

function NotasList() {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [numero, setNumero] = useState("");
  const [motivo, setMotivo] = useState("");
  const [dataEmissao, setDataEmissao] = useState("");
  const [de, setDe] = useState("");
  const [ate, setAte] = useState("");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const [toDelete, setToDelete] = useState<Nota | null>(null);
  const [deleting, setDeleting] = useState(false);

  const { data, isLoading } = useQuery({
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
    const s = search.trim().toLowerCase();
    const num = numero.trim().toLowerCase();
    const mot = motivo.trim().toLowerCase();
    let list = (data ?? []).filter((n) => {
      if (s && !n.fornecedor.toLowerCase().includes(s)) return false;
      if (num && !(n.numero_nota ?? "").toLowerCase().includes(num)) return false;
      if (mot && !n.motivo_devolucao.toLowerCase().includes(mot)) return false;
      if (dataEmissao && n.data_emissao !== dataEmissao) return false;
      if (de && n.data_emissao < de) return false;
      if (ate && n.data_emissao > ate) return false;
      return true;
    });
    list = [...list].sort((a, b) => {
      const cmp = a.data_emissao.localeCompare(b.data_emissao);
      return sortDir === "asc" ? cmp : -cmp;
    });
    return list;
  }, [data, search, numero, motivo, dataEmissao, de, ate, sortDir]);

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

  return (
    <div className="space-y-6">
      <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 sm:flex sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight truncate">Notas Fiscais</h1>
          <p className="text-sm text-muted-foreground mt-1">
            {filtered.length} {filtered.length === 1 ? "registro" : "registros"}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Button
            variant="outline"
            size="sm"
            onClick={() => exportToExcel(filtered)}
            disabled={filtered.length === 0}
          >
            <FileSpreadsheet className="h-4 w-4 mr-1.5" />
            <span className="hidden sm:inline">Excel</span>
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => exportToPDF(filtered)}
            disabled={filtered.length === 0}
          >
            <FileDown className="h-4 w-4 mr-1.5" />
            <span className="hidden sm:inline">PDF</span>
          </Button>
          <Button asChild size="sm">
            <Link to="/notas/nova">
              <Plus className="h-4 w-4 mr-1.5" /> Nova
            </Link>
          </Button>
        </div>
      </header>

      <div className="rounded-xl border bg-card p-4 sm:p-5 shadow-sm">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div className="relative sm:col-span-2 lg:col-span-1">
            <Label className="text-xs">Fornecedor</Label>
            <Search className="absolute left-3 top-[34px] h-4 w-4 text-muted-foreground pointer-events-none" />
            <Input
              className="pl-9"
              placeholder="Buscar fornecedor..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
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
        {(search || numero || motivo || dataEmissao || de || ate) && (
          <div className="mt-3">
            <Button variant="ghost" size="sm" onClick={clearFilters}>
              Limpar filtros
            </Button>
          </div>
        )}
      </div>

      <div className="rounded-xl border bg-card shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
              <tr>
                <th className="text-left px-4 py-3 font-semibold">Fornecedor</th>
                <th className="text-left px-4 py-3 font-semibold">
                  <button
                    onClick={() => setSortDir(sortDir === "asc" ? "desc" : "asc")}
                    className="inline-flex items-center gap-1 hover:text-foreground"
                  >
                    Emissão
                    {sortDir === "asc" ? <ArrowUp className="h-3 w-3" /> : sortDir === "desc" ? <ArrowDown className="h-3 w-3" /> : <ArrowUpDown className="h-3 w-3" />}
                  </button>
                </th>
                <th className="text-left px-4 py-3 font-semibold">Motivo</th>
                <th className="text-left px-4 py-3 font-semibold">Arquivo</th>
                <th className="text-left px-4 py-3 font-semibold">Cadastro</th>
                <th className="text-right px-4 py-3 font-semibold">Ações</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan={6} className="px-4 py-12 text-center text-muted-foreground">Carregando…</td></tr>
              ) : paginated.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-16 text-center">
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
                  <tr key={n.id} className="border-t hover:bg-accent/30 transition-colors">
                    <td className="px-4 py-3 font-medium">{n.fornecedor}</td>
                    <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">{formatDate(n.data_emissao)}</td>
                    <td className="px-4 py-3 text-muted-foreground max-w-xs">
                      <div className="truncate">{n.motivo_devolucao}</div>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground max-w-[180px]">
                      <div className="truncate">{n.nome_arquivo ?? "—"}</div>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">{formatDateTime(n.data_cadastro)}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <IconBtn label="Visualizar" as={Link} to="/notas/$id" params={{ id: n.id }}><Eye className="h-4 w-4" /></IconBtn>
                        <IconBtn label="Editar" as={Link} to="/notas/$id/editar" params={{ id: n.id }}><Pencil className="h-4 w-4" /></IconBtn>
                        {n.arquivo_url && (
                          <IconBtn label="Baixar arquivo" onClick={() => handleDownload(n)}><Download className="h-4 w-4" /></IconBtn>
                        )}
                        <IconBtn label="Excluir" onClick={() => setToDelete(n)} destructive><Trash2 className="h-4 w-4" /></IconBtn>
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
              <Button variant="outline" size="sm" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={currentPage === 1}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button variant="outline" size="sm" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages}>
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

/* Small helper that renders either a Link or a button, both styled as an icon action */
function IconBtn(
  props:
    | ({ label: string; as: typeof Link; children: React.ReactNode; destructive?: boolean } & React.ComponentProps<typeof Link>)
    | { label: string; as?: undefined; onClick: () => void; children: React.ReactNode; destructive?: boolean },
) {
  const cls = `inline-flex h-8 w-8 items-center justify-center rounded-md border transition-colors ${
    props.destructive
      ? "border-transparent text-destructive hover:bg-destructive/10"
      : "border-transparent text-muted-foreground hover:bg-accent hover:text-foreground"
  }`;
  if ("as" in props && props.as) {
    const { label, as: _as, children, destructive: _d, ...rest } = props;
    return (
      // @ts-expect-error passthrough to Link
      <Link {...rest} className={cls} title={label} aria-label={label}>
        {children}
      </Link>
    );
  }
  const { label, onClick, children } = props as { label: string; onClick: () => void; children: React.ReactNode };
  return (
    <button type="button" onClick={onClick} className={cls} title={label} aria-label={label}>
      {children}
    </button>
  );
}
