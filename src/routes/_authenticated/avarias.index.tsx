import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  PackageX,
  Plus,
  Loader2,
  Search,
  AlertTriangle,
  Clock,
  RotateCcw,
  CheckCircle2,
  Truck,
  ArrowRight,
  Trash2,
  Target,
  Flag,
  CheckSquare,
  X,
  FileSpreadsheet,
  Recycle,
  Undo2,
} from "lucide-react";

import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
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
  listar,
  atualizar,
  remover,
  STATUS_LABEL,
  STATUS_ORDER,
  DESTINO_LABEL,
  DESTINO_ORDER,
  ORIGEM_LABEL,
  ORIGEM_ORDER,
  diasEmAberto,
  diasUltimaMovimentacao,
  type Avaria,
  type AvariaStatus,
  type AvariaDestino,
  type AvariaOrigem,
} from "@/services/avarias.service";
import { listarFornecedores, normalizarFornecedor, normalizeSearch } from "@/lib/notas";
import { formatDate } from "@/services/format";
import { exportAvariasToExcel } from "@/lib/exports";



export const Route = createFileRoute("/_authenticated/avarias/")({
  head: () => ({
    meta: [
      { title: "Troca e Avaria — NotaFiscal" },
      {
        name: "description",
        content: "Controle operacional de pendências de troca e avaria.",
      },
    ],
  }),
  component: AvariasPage,
});

function statusBadgeClasses(s: AvariaStatus): string {
  switch (s) {
    case "em_analise":
      return "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200";
    case "aguardando_decisao":
      return "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200";
    case "aguardando_devolucao":
      return "bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-200";
    case "aguardando_coleta":
      return "bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-200";
    case "finalizado":
      return "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200";
  }
}

function AvariasPage() {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"todos" | AvariaStatus>("todos");
  const [destinoFilter, setDestinoFilter] = useState<"todos" | AvariaDestino>("todos");
  const [origemFilter, setOrigemFilter] = useState<"todos" | AvariaOrigem>("todos");
  const [fornecedorFilter, setFornecedorFilter] = useState<string>("todos");
  const [categoriaFilter, setCategoriaFilter] = useState<string>("todos");
  const [periodo, setPeriodo] = useState<"todos" | "7" | "30" | "90">("todos");

  const { data: avarias = [], isLoading } = useQuery<Avaria[]>({
    queryKey: ["avarias"],
    queryFn: listar,
  });

  const { data: fornecedores = [] } = useQuery({
    queryKey: ["fornecedores"],
    queryFn: listarFornecedores,
    staleTime: 60_000,
  });

  const categorias = useMemo(() => {
    const set = new Set<string>();
    for (const a of avarias) if (a.categoria) set.add(a.categoria);
    return Array.from(set).sort();
  }, [avarias]);

  const stats = useMemo(() => {
    const mesAtual = new Date();
    const inicioMes = new Date(mesAtual.getFullYear(), mesAtual.getMonth(), 1).getTime();
    const noMes = (iso: string | null) => (iso ? new Date(iso).getTime() >= inicioMes : false);
    const abertas = avarias.filter((a) => a.status !== "finalizado");
    return {
      emAberto: abertas.length,
      aguardandoDev: abertas.filter((a) => a.status === "aguardando_devolucao").length,
      aguardandoColeta: abertas.filter(
        (a) =>
          a.status === "aguardando_coleta" ||
          (a.status !== "finalizado" && a.destino_previsto === "descartar"),
      ).length,
      finalizadasMes: avarias.filter(
        (a) => a.status === "finalizado" && noMes(a.finalizada_em ?? a.updated_at),
      ).length,
    };
  }, [avarias]);

  const atencao = useMemo(() => {
    return avarias
      .filter((a) => a.status !== "finalizado")
      .map((a) => ({ ...a, dias: diasEmAberto(a) }))
      .sort((a, b) => b.dias - a.dias)
      .slice(0, 8);
  }, [avarias]);

  const boards = useMemo(() => {
    const abertas = avarias.filter((a) => a.status !== "finalizado");
    const somaQtd = (arr: Avaria[]) =>
      arr.reduce((acc, a) => acc + Number(a.quantidade_total || 0), 0);
    const troca = abertas
      .filter((a) => a.destino_previsto === "devolver_fornecedor")
      .sort((a, b) => diasEmAberto(b) - diasEmAberto(a));
    const descarte = abertas
      .filter(
        (a) =>
          a.destino_previsto === "descartar" ||
          a.destino_previsto === "aproveitamento_interno",
      )
      .sort((a, b) => diasEmAberto(b) - diasEmAberto(a));
    return {
      troca: { itens: troca, qtd: somaQtd(troca) },
      descarte: { itens: descarte, qtd: somaQtd(descarte) },
    };
  }, [avarias]);

  const filtered = useMemo(() => {
    const q = normalizeSearch(search);
    const limitDays = periodo === "todos" ? null : periodo === "7" ? 7 : periodo === "30" ? 30 : 90;
    const fornKey = fornecedorFilter !== "todos" ? normalizarFornecedor(fornecedorFilter) : "";
    return avarias.filter((a) => {
      if (statusFilter !== "todos" && a.status !== statusFilter) return false;
      if (destinoFilter !== "todos" && a.destino_previsto !== destinoFilter) return false;
      if (origemFilter !== "todos" && a.origem !== origemFilter) return false;
      if (categoriaFilter !== "todos" && a.categoria !== categoriaFilter) return false;
      if (fornKey && normalizarFornecedor(a.fornecedor) !== fornKey) return false;
      if (limitDays != null && diasEmAberto(a) > limitDays) return false;
      if (!q) return true;
      const hay = [
        a.produto,
        a.fornecedor,
        a.sku,
        a.ean,
        a.dun,
        a.categoria,
        a.codigo,
        a.motivo,
        a.observacoes,
        a.responsavel,
      ]
        .map(normalizeSearch)
        .join(" ");
      return hay.includes(q);
    });
  }, [
    avarias,
    search,
    statusFilter,
    destinoFilter,
    origemFilter,
    categoriaFilter,
    fornecedorFilter,
    periodo,
  ]);

  // ---- Seleção múltipla + ações em massa ----
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [dialogo, setDialogo] = useState<null | "destino" | "status" | "excluir" | "finalizar">(null);
  const [novoDestino, setNovoDestino] = useState<AvariaDestino>("aguardando_definicao");
  const [novoStatus, setNovoStatus] = useState<AvariaStatus>("em_analise");

  const filteredIds = useMemo(() => filtered.map((a) => a.id), [filtered]);
  const selectedIds = useMemo(() => filteredIds.filter((id) => selected.has(id)), [filteredIds, selected]);
  const allSelected = filteredIds.length > 0 && filteredIds.every((id) => selected.has(id));
  const someSelected = selectedIds.length > 0 && !allSelected;

  function toggleAll() {
    setSelected((prev) => {
      const next = new Set(prev);
      if (allSelected) {
        for (const id of filteredIds) next.delete(id);
      } else {
        for (const id of filteredIds) next.add(id);
      }
      return next;
    });
  }
  function toggleOne(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  function clearSelection() {
    setSelected(new Set());
  }

  const bulkMutation = useMutation({
    mutationFn: async (op: {
      tipo: "destino" | "status" | "excluir" | "finalizar";
      ids: string[];
      destino?: AvariaDestino;
      status?: AvariaStatus;
    }) => {
      const results = await Promise.allSettled(
        op.ids.map((id) => {
          if (op.tipo === "excluir") return remover(id);
          if (op.tipo === "destino") return atualizar(id, { destino_previsto: op.destino! });
          if (op.tipo === "finalizar") return atualizar(id, { status: "finalizado" });
          return atualizar(id, { status: op.status! });
        }),
      );
      const ok = results.filter((r) => r.status === "fulfilled").length;
      const fail = results.length - ok;
      return { ok, fail };
    },
    onSuccess: ({ ok, fail }) => {
      queryClient.invalidateQueries({ queryKey: ["avarias"] });
      if (fail === 0) toast.success(`${ok} ocorrência(s) atualizada(s).`);
      else toast.warning(`${ok} atualizada(s), ${fail} com erro.`);
      clearSelection();
      setDialogo(null);
    },
    onError: (e: Error) => toast.error(e.message || "Falha na operação em massa."),
  });

  function aplicar(tipo: "destino" | "status" | "excluir" | "finalizar") {
    if (selectedIds.length === 0) return;
    bulkMutation.mutate({ tipo, ids: selectedIds, destino: novoDestino, status: novoStatus });
  }


  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2">
            <PackageX className="h-7 w-7 text-primary" /> Troca e Avaria
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Controle operacional de pendências — cada ocorrência acompanhada até o destino final.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            size="lg"
            onClick={() => {
              if (filtered.length === 0) {
                toast.info("Nenhuma ocorrência para exportar");
                return;
              }
              exportAvariasToExcel(filtered);
              toast.success(`Exportadas ${filtered.length} ocorrência(s)`);
            }}
            disabled={filtered.length === 0}
          >
            <FileSpreadsheet className="h-4 w-4 mr-2" /> Exportar Excel
          </Button>
          <Button asChild size="lg">
            <Link to="/avarias/nova">
              <Plus className="h-4 w-4 mr-2" /> Nova ocorrência
            </Link>
          </Button>
        </div>
      </div>




      {/* Cards operacionais */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Em aberto" value={stats.emAberto} icon={Clock} tone="warn" />
        <StatCard
          label="Aguardando devolução"
          value={stats.aguardandoDev}
          icon={RotateCcw}
          tone="info"
        />
        <StatCard
          label="Aguardando coleta/descarte"
          value={stats.aguardandoColeta}
          icon={Truck}
          tone="warn"
        />
        <StatCard
          label="Finalizadas no mês"
          value={stats.finalizadasMes}
          icon={CheckCircle2}
          tone="ok"
        />
      </div>

      {/* Necessitam atenção */}
      <div className="rounded-xl border bg-card p-4 sm:p-5 shadow-sm">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-semibold flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-600" /> Necessitam atenção
          </h2>
          <span className="text-xs text-muted-foreground">
            {atencao.length} {atencao.length === 1 ? "ocorrência" : "ocorrências"}
          </span>
        </div>
        {atencao.length === 0 ? (
          <div className="py-6 text-center text-sm text-muted-foreground">
            Nenhuma pendência em aberto. 🎉
          </div>
        ) : (
          <ul className="divide-y">
            {atencao.map((a) => (
              <li key={a.id} className="py-2.5 flex items-center gap-3">
                <span
                  className={`text-[10px] font-medium px-2 py-0.5 rounded ${statusBadgeClasses(a.status)}`}
                >
                  {STATUS_LABEL[a.status]}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium truncate">{a.produto}</div>
                  <div className="text-xs text-muted-foreground truncate">
                    {a.fornecedor} • {DESTINO_LABEL[a.destino_previsto]}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div
                    className={`text-xs font-semibold ${a.dias > 7 ? "text-destructive" : "text-muted-foreground"}`}
                  >
                    {a.dias === 0 ? "hoje" : `há ${a.dias}d`}
                  </div>
                  <Link
                    to="/avarias/$id"
                    params={{ id: a.id }}
                    className="text-[11px] text-primary hover:underline inline-flex items-center gap-0.5"
                  >
                    abrir <ArrowRight className="h-3 w-3" />
                  </Link>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Boards de destino: troca vs descarte/aproveitamento */}
      <div className="grid gap-4 lg:grid-cols-2">
        <DestinoBoard
          tone="troca"
          icon={Undo2}
          titulo="Troca com fornecedor"
          descricao="Ocorrências que voltarão para o fornecedor."
          itens={boards.troca.itens}
          quantidade={boards.troca.qtd}
          destinoFiltro="devolver_fornecedor"
          onVerTodos={() => {
            setDestinoFilter("devolver_fornecedor");
            setStatusFilter("todos");
          }}
        />
        <DestinoBoard
          tone="descarte"
          icon={Recycle}
          titulo="Descarte / Aproveitamento"
          descricao="Itens que serão descartados ou reaproveitados internamente."
          itens={boards.descarte.itens}
          quantidade={boards.descarte.qtd}
          destinoFiltro="descartar"
          onVerTodos={() => {
            setDestinoFilter("descartar");
            setStatusFilter("todos");
          }}
        />
      </div>

      {/* Filtros + lista */}
      <div className="rounded-xl border bg-card p-4 sm:p-5 shadow-sm space-y-4">

        <div className="grid gap-3 md:grid-cols-6">
          <div className="relative md:col-span-2">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar produto, SKU, EAN, DUN, fornecedor…"
              className="pl-9"
            />
          </div>
          <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as typeof statusFilter)}>
            <SelectTrigger>
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos os status</SelectItem>
              {STATUS_ORDER.map((s) => (
                <SelectItem key={s} value={s}>
                  {STATUS_LABEL[s]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={destinoFilter} onValueChange={(v) => setDestinoFilter(v as typeof destinoFilter)}>
            <SelectTrigger>
              <SelectValue placeholder="Destino" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos os destinos</SelectItem>
              {DESTINO_ORDER.map((d) => (
                <SelectItem key={d} value={d}>
                  {DESTINO_LABEL[d]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={origemFilter} onValueChange={(v) => setOrigemFilter(v as typeof origemFilter)}>
            <SelectTrigger>
              <SelectValue placeholder="Origem" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todas as origens</SelectItem>
              {ORIGEM_ORDER.map((o) => (
                <SelectItem key={o} value={o}>
                  {ORIGEM_LABEL[o]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={periodo} onValueChange={(v) => setPeriodo(v as typeof periodo)}>
            <SelectTrigger>
              <SelectValue placeholder="Período" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Qualquer período</SelectItem>
              <SelectItem value="7">Últimos 7 dias</SelectItem>
              <SelectItem value="30">Últimos 30 dias</SelectItem>
              <SelectItem value="90">Últimos 90 dias</SelectItem>
            </SelectContent>
          </Select>
          <Select value={fornecedorFilter} onValueChange={setFornecedorFilter}>
            <SelectTrigger>
              <SelectValue placeholder="Fornecedor" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos os fornecedores</SelectItem>
              {fornecedores.map((f) => (
                <SelectItem key={f} value={f}>
                  {f}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={categoriaFilter} onValueChange={setCategoriaFilter}>
            <SelectTrigger>
              <SelectValue placeholder="Categoria" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todas as categorias</SelectItem>
              {categorias.map((c) => (
                <SelectItem key={c} value={c}>
                  {c}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {selectedIds.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border bg-muted/40 px-3 py-2">
            <span className="text-sm font-medium mr-2">
              {selectedIds.length} selecionada(s)
            </span>
            <Button size="sm" variant="outline" onClick={() => setDialogo("destino")} disabled={bulkMutation.isPending}>
              <Target className="h-3.5 w-3.5 mr-1.5" /> Alterar destino
            </Button>
            <Button size="sm" variant="outline" onClick={() => setDialogo("status")} disabled={bulkMutation.isPending}>
              <Flag className="h-3.5 w-3.5 mr-1.5" /> Alterar status
            </Button>
            <Button size="sm" variant="outline" onClick={() => setDialogo("finalizar")} disabled={bulkMutation.isPending}>
              <CheckSquare className="h-3.5 w-3.5 mr-1.5" /> Finalizar ocorrências
            </Button>
            <Button size="sm" variant="destructive" onClick={() => setDialogo("excluir")} disabled={bulkMutation.isPending}>
              <Trash2 className="h-3.5 w-3.5 mr-1.5" /> Excluir
            </Button>
            <Button size="sm" variant="ghost" onClick={clearSelection} disabled={bulkMutation.isPending} className="ml-auto">
              <X className="h-3.5 w-3.5 mr-1.5" /> Limpar
            </Button>
          </div>
        )}

        {isLoading ? (
          <div className="py-12 text-center text-muted-foreground">
            <Loader2 className="h-6 w-6 mx-auto animate-spin" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center text-muted-foreground">
            <PackageX className="h-10 w-10 mx-auto opacity-40 mb-2" />
            <p>Nenhuma ocorrência encontrada.</p>
          </div>
        ) : (
          <div className="overflow-x-auto -mx-4 sm:mx-0">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left border-b text-muted-foreground text-xs uppercase">
                  <th className="py-2 px-3 font-medium w-8">
                    <Checkbox
                      checked={allSelected ? true : someSelected ? "indeterminate" : false}
                      onCheckedChange={toggleAll}
                      aria-label="Selecionar todas"
                    />
                  </th>
                  <th className="py-2 px-3 font-medium">Data</th>
                  <th className="py-2 px-3 font-medium">Produto</th>
                  <th className="py-2 px-3 font-medium">SKU / EAN</th>
                  <th className="py-2 px-3 font-medium">Fornecedor</th>
                  <th className="py-2 px-3 font-medium text-right">Qtd.</th>
                  <th className="py-2 px-3 font-medium">Destino</th>
                  <th className="py-2 px-3 font-medium">Status</th>
                  <th className="py-2 px-3 font-medium text-right">Dias</th>
                  <th className="py-2 px-3 font-medium text-right">Últ. mov.</th>
                  <th className="py-2 px-3 font-medium text-right">Ações</th>
                </tr>
              </thead>

              <tbody>
                {filtered.map((a) => {
                  const dias = diasEmAberto(a);
                  const dmov = diasUltimaMovimentacao(a);
                  return (
                    <tr key={a.id} className={`border-b last:border-0 hover:bg-muted/30 ${selected.has(a.id) ? "bg-primary/5" : ""}`}>
                      <td className="py-3 px-3">
                        <Checkbox
                          checked={selected.has(a.id)}
                          onCheckedChange={() => toggleOne(a.id)}
                          aria-label={`Selecionar ${a.produto}`}
                        />
                      </td>
                      <td className="py-3 px-3 text-muted-foreground whitespace-nowrap">
                        {formatDate(a.data_registro)}
                      </td>

                      <td className="py-3 px-3 font-medium">
                        <div className="truncate max-w-[220px]" title={a.produto}>
                          {a.produto}
                        </div>
                        {a.categoria && (
                          <div className="text-[11px] text-muted-foreground">{a.categoria}</div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-xs text-muted-foreground whitespace-nowrap">
                        {a.sku && <div>SKU {a.sku}</div>}
                        {a.ean && <div className="text-[11px]">EAN {a.ean}</div>}
                        {!a.sku && !a.ean && "—"}
                      </td>
                      <td className="py-3 px-3 text-muted-foreground truncate max-w-[160px]" title={a.fornecedor}>
                        {a.fornecedor}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums">
                        {Number(a.quantidade_total).toLocaleString("pt-BR")}
                      </td>
                      <td className="py-3 px-3 text-xs text-muted-foreground">
                        {DESTINO_LABEL[a.destino_previsto]}
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`inline-block text-[10px] font-medium px-2 py-0.5 rounded ${statusBadgeClasses(a.status)}`}
                        >
                          {STATUS_LABEL[a.status]}
                        </span>
                      </td>
                      <td
                        className={`py-3 px-3 text-right text-xs font-semibold ${dias > 7 && a.status !== "finalizado" ? "text-destructive" : "text-muted-foreground"}`}
                      >
                        {a.status === "finalizado" ? "—" : `${dias}d`}
                      </td>
                      <td className="py-3 px-3 text-right text-xs text-muted-foreground">
                        {dmov === 0 ? "hoje" : `há ${dmov}d`}
                      </td>
                      <td className="py-3 px-3 text-right">
                        <Button asChild size="sm" variant="ghost">
                          <Link to="/avarias/$id" params={{ id: a.id }}>
                            Abrir <ArrowRight className="h-3.5 w-3.5 ml-1" />
                          </Link>
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Dialog: alterar destino */}
      <Dialog open={dialogo === "destino"} onOpenChange={(o) => !o && setDialogo(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Alterar destino</DialogTitle>
            <DialogDescription>
              O destino será alterado em {selectedIds.length} ocorrência(s) selecionada(s).
            </DialogDescription>
          </DialogHeader>
          <Select value={novoDestino} onValueChange={(v) => setNovoDestino(v as AvariaDestino)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {DESTINO_ORDER.map((d) => (
                <SelectItem key={d} value={d}>{DESTINO_LABEL[d]}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogo(null)}>Cancelar</Button>
            <Button onClick={() => aplicar("destino")} disabled={bulkMutation.isPending}>
              {bulkMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Aplicar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Dialog: alterar status */}
      <Dialog open={dialogo === "status"} onOpenChange={(o) => !o && setDialogo(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Alterar status</DialogTitle>
            <DialogDescription>
              O status será alterado em {selectedIds.length} ocorrência(s) selecionada(s).
            </DialogDescription>
          </DialogHeader>
          <Select value={novoStatus} onValueChange={(v) => setNovoStatus(v as AvariaStatus)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STATUS_ORDER.map((s) => (
                <SelectItem key={s} value={s}>{STATUS_LABEL[s]}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogo(null)}>Cancelar</Button>
            <Button onClick={() => aplicar("status")} disabled={bulkMutation.isPending}>
              {bulkMutation.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Aplicar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirmar finalizar */}
      <AlertDialog open={dialogo === "finalizar"} onOpenChange={(o) => !o && setDialogo(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Finalizar ocorrências</AlertDialogTitle>
            <AlertDialogDescription>
              Marcar {selectedIds.length} ocorrência(s) como finalizada(s)?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => aplicar("finalizar")} disabled={bulkMutation.isPending}>
              Finalizar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Confirmar exclusão */}
      <AlertDialog open={dialogo === "excluir"} onOpenChange={(o) => !o && setDialogo(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir ocorrências</AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação não pode ser desfeita. {selectedIds.length} ocorrência(s) serão excluídas permanentemente.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => aplicar("excluir")}
              disabled={bulkMutation.isPending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>

  );
}

function StatCard({
  label,
  value,
  icon: Icon,
  tone,
}: {
  label: string;
  value: number | string;
  icon: React.ComponentType<{ className?: string }>;
  tone?: "warn" | "info" | "ok";
}) {
  const toneClass =
    tone === "warn"
      ? "text-amber-600"
      : tone === "info"
        ? "text-primary"
        : tone === "ok"
          ? "text-emerald-600"
          : "text-foreground";
  return (
    <div className="rounded-xl border bg-card p-5 shadow-sm">
      <div className="flex items-start justify-between">
        <div className="text-xs uppercase font-medium text-muted-foreground">{label}</div>
        <Icon className={`h-4 w-4 ${toneClass}`} />
      </div>
      <div className={`text-3xl font-bold mt-1 ${toneClass}`}>{value}</div>
    </div>
  );
}

function DestinoBoard({
  tone,
  icon: Icon,
  titulo,
  descricao,
  itens,
  quantidade,
  onVerTodos,
}: {
  tone: "troca" | "descarte";
  icon: React.ComponentType<{ className?: string }>;
  titulo: string;
  descricao: string;
  itens: Avaria[];
  quantidade: number;
  destinoFiltro: AvariaDestino;
  onVerTodos: () => void;
}) {
  const palette =
    tone === "troca"
      ? {
          ring: "ring-sky-200 dark:ring-sky-900",
          header:
            "bg-gradient-to-br from-sky-50 to-sky-100/60 dark:from-sky-950/40 dark:to-sky-900/20",
          iconWrap: "bg-sky-500 text-white shadow-sky-500/30",
          accent: "text-sky-700 dark:text-sky-300",
          chip: "bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-200",
          dot: "bg-sky-500",
        }
      : {
          ring: "ring-emerald-200 dark:ring-emerald-900",
          header:
            "bg-gradient-to-br from-emerald-50 to-emerald-100/60 dark:from-emerald-950/40 dark:to-emerald-900/20",
          iconWrap: "bg-emerald-600 text-white shadow-emerald-500/30",
          accent: "text-emerald-700 dark:text-emerald-300",
          chip: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200",
          dot: "bg-emerald-500",
        };

  const preview = itens.slice(0, 6);
  const restantes = Math.max(0, itens.length - preview.length);

  return (
    <div className={`rounded-2xl border bg-card shadow-sm ring-1 ${palette.ring} overflow-hidden flex flex-col`}>
      <div className={`p-5 ${palette.header}`}>
        <div className="flex items-start gap-4">
          <div className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl shadow-lg ${palette.iconWrap}`}>
            <Icon className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h3 className={`font-semibold text-base ${palette.accent}`}>{titulo}</h3>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">{descricao}</p>
          </div>
          <div className="text-right shrink-0">
            <div className={`text-3xl font-bold leading-none ${palette.accent}`}>
              {itens.length}
            </div>
            <div className="text-[11px] text-muted-foreground mt-1">
              {itens.length === 1 ? "ocorrência" : "ocorrências"}
            </div>
          </div>
        </div>
        <div className="mt-4 flex items-center justify-between text-xs">
          <span className="text-muted-foreground">
            Total de unidades:{" "}
            <span className={`font-semibold ${palette.accent}`}>
              {quantidade.toLocaleString("pt-BR")}
            </span>
          </span>
          <button
            type="button"
            onClick={onVerTodos}
            className={`inline-flex items-center gap-1 font-medium hover:underline ${palette.accent}`}
          >
            Ver todos <ArrowRight className="h-3 w-3" />
          </button>
        </div>
      </div>

      <div className="p-4 flex-1">
        {preview.length === 0 ? (
          <div className="py-8 text-center text-sm text-muted-foreground">
            Nenhuma ocorrência nesta categoria.
          </div>
        ) : (
          <ul className="space-y-2">
            {preview.map((a) => {
              const dias = diasEmAberto(a);
              return (
                <li
                  key={a.id}
                  className="group flex items-center gap-3 rounded-lg border bg-background/60 px-3 py-2 hover:border-primary/40 hover:bg-muted/40 transition-colors"
                >
                  <span className={`h-2 w-2 rounded-full ${palette.dot} shrink-0`} />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium truncate" title={a.produto}>
                      {a.produto}
                    </div>
                    <div className="text-[11px] text-muted-foreground truncate">
                      {a.fornecedor}
                      {a.sku ? ` • SKU ${a.sku}` : ""}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-sm font-semibold tabular-nums">
                      {Number(a.quantidade_total).toLocaleString("pt-BR")}
                    </div>
                    <div className={`text-[10px] ${dias > 7 ? "text-destructive font-semibold" : "text-muted-foreground"}`}>
                      {dias === 0 ? "hoje" : `${dias}d`}
                    </div>
                  </div>
                  <Link
                    to="/avarias/$id"
                    params={{ id: a.id }}
                    className="opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-primary transition-opacity"
                    aria-label={`Abrir ${a.produto}`}
                  >
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
        {restantes > 0 && (
          <button
            type="button"
            onClick={onVerTodos}
            className={`mt-3 w-full text-xs font-medium py-2 rounded-lg border border-dashed hover:bg-muted/40 ${palette.accent}`}
          >
            + {restantes} {restantes === 1 ? "outra" : "outras"} ocorrência(s)
          </button>
        )}
      </div>
    </div>
  );
}

