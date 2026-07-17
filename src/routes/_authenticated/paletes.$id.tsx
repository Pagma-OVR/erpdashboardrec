import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowLeft,
  Loader2,
  ScanLine,
  Search,
  Check,
  X,
  Plus,
  Package,
  Truck,
  Recycle,
  Pencil,
  Trash2,
  Boxes,
  Store,
  FileText,
  CalendarClock,
  User,
  AlertCircle,
  Lock,
  FileSpreadsheet,
  Download,
} from "lucide-react";
import * as XLSX from "xlsx";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
import { cn } from "@/lib/utils";
import {
  obter,
  listarItens,
  atualizar,
  finalizar,
  remover as removerPalete,
  PALETE_STATUS_LABEL,
  statusBadgeClasses,
  type Palete,
} from "@/services/paletes.service";
import {
  criarComProduto,
  atualizar as atualizarAvaria,
  remover as removerAvaria,
  type Avaria,
} from "@/services/avarias.service";
import {
  buscarProdutos,
  conciliarFornecedor,
  type ProdutoCatalogo,
} from "@/services/catalogo.service";
import { formatDate, formatDateTime } from "@/services/format";

export const Route = createFileRoute("/_authenticated/paletes/$id")({
  head: () => ({ meta: [{ title: "Palete — Troca e Avaria" }] }),
  component: PaleteDetailPage,
});

function PaleteDetailPage() {
  const { id } = Route.useParams();
  const qc = useQueryClient();
  const navigate = useNavigate();

  const { data: palete, isLoading: loadingP } = useQuery<Palete | null>({
    queryKey: ["palete", id],
    queryFn: () => obter(id),
  });
  const { data: itens = [], isLoading: loadingI } = useQuery<Avaria[]>({
    queryKey: ["palete-itens", id],
    queryFn: () => listarItens(id),
  });

  const emMontagem = palete?.status === "em_montagem";

  const totais = useMemo(() => {
    let dist = 0;
    let desc = 0;
    for (const it of itens) {
      dist += Number(it.quantidade_aproveitavel || 0);
      desc += Number(it.quantidade_descarte || 0);
    }
    return { produtos: itens.length, dist, desc, total: dist + desc };
  }, [itens]);

  // ============= Bipagem =============
  const [termo, setTermo] = useState("");
  const [buscando, setBuscando] = useState(false);
  const [resultados, setResultados] = useState<ProdutoCatalogo[]>([]);
  const [produto, setProduto] = useState<ProdutoCatalogo | null>(null);
  const [fornecedorAtual, setFornecedorAtual] = useState("");
  const [qDist, setQDist] = useState("");
  const [qDesc, setQDesc] = useState("");
  const [obsItem, setObsItem] = useState("");
  const [editAvariaId, setEditAvariaId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const scanRef = useRef<HTMLInputElement | null>(null);
  const distRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (emMontagem) scanRef.current?.focus();
  }, [emMontagem]);

  const parseNum = (v: string) => {
    if (!v.trim()) return 0;
    const n = Number(v.replace(",", "."));
    return Number.isFinite(n) ? n : 0;
  };
  const nDist = parseNum(qDist);
  const nDesc = parseNum(qDesc);
  const nTotal = nDist + nDesc;
  const podeAdicionar = !!produto && nTotal > 0;

  const executarBusca = async (raw?: string) => {
    const t = (raw ?? termo).trim();
    if (!t) return;
    setBuscando(true);
    try {
      const res = await buscarProdutos(t, 15);
      setResultados(res);
      if (res.length === 1) await selecionarProduto(res[0]);
      else if (res.length === 0) toast.error("Produto não encontrado no catálogo");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro na busca");
    } finally {
      setBuscando(false);
    }
  };

  const selecionarProduto = async (p: ProdutoCatalogo) => {
    setProduto(p);
    setResultados([]);
    setTermo("");
    let forn = "";
    try {
      if (p.fornecedor_id || p.nome_fornecedor_origem) {
        const { fornecedor_id } = await conciliarFornecedor({
          nomeOrigem: p.nome_fornecedor_origem,
          codigoOrigem: p.codigo_fornecedor_origem,
        });
        const fid = p.fornecedor_id ?? fornecedor_id;
        if (fid) {
          const { data } = await supabase
            .from("fornecedores")
            .select("nome")
            .eq("id", fid)
            .maybeSingle();
          const row = data as unknown as { nome: string } | null;
          if (row?.nome) forn = row.nome;
        }
        if (!forn && p.nome_fornecedor_origem) forn = p.nome_fornecedor_origem;
      }
    } catch {
      forn = p.nome_fornecedor_origem ?? "";
    }
    setFornecedorAtual(forn);
    setTimeout(() => distRef.current?.focus(), 50);
  };

  const limparProdutoAtual = () => {
    setProduto(null);
    setFornecedorAtual("");
    setQDist("");
    setQDesc("");
    setObsItem("");
    setResultados([]);
    setTermo("");
    setEditAvariaId(null);
    setTimeout(() => scanRef.current?.focus(), 20);
  };

  const adicionarOuSalvar = async () => {
    if (!produto || !podeAdicionar) return;
    setSaving(true);
    try {
      const { data: userData } = await supabase.auth.getUser();
      const userId = userData.user?.id;
      if (!userId) throw new Error("Sessão expirada");
      if (editAvariaId) {
        await atualizarAvaria(editAvariaId, {
          quantidade_aproveitavel: nDist,
          quantidade_descarte: nDesc,
          quantidade_total: nTotal,
          observacoes: obsItem.trim() || null,
        });
        toast.success("Item atualizado");
      } else {
        await criarComProduto({
          userId,
          produto,
          fornecedor: fornecedorAtual || "—",
          quantidade_total: nTotal,
          quantidade_aproveitavel: nDist,
          quantidade_descarte: nDesc,
          origem: "cd",
          destino_previsto: "aguardando_definicao",
          observacoes: obsItem.trim() || null,
          responsavel: palete?.responsavel ?? null,
          lote_id: id,
        });
        toast.success(`${produto.descricao.slice(0, 40)} adicionado`);
      }
      qc.invalidateQueries({ queryKey: ["palete-itens", id] });
      limparProdutoAtual();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao gravar item");
    } finally {
      setSaving(false);
    }
  };

  const editarItem = (a: Avaria) => {
    // reconstroi produto minimamente a partir da avaria
    setProduto({
      id: a.produto_id ?? "manual",
      sku: a.sku,
      descricao: a.produto,
      ean: a.ean,
      dun: a.dun,
      categoria: a.categoria,
      unidade: null,
      fornecedor_id: a.fornecedor_id,
      nome_fornecedor_origem: null,
      codigo_fornecedor_origem: null,
      ativo: true,
      atributos: null,
    } as unknown as ProdutoCatalogo);
    setFornecedorAtual(a.fornecedor ?? "");
    setQDist(String(a.quantidade_aproveitavel ?? 0));
    setQDesc(String(a.quantidade_descarte ?? 0));
    setObsItem(a.observacoes ?? "");
    setEditAvariaId(a.id);
    setTimeout(() => distRef.current?.focus(), 20);
  };

  const excluirItem = async (a: Avaria) => {
    try {
      await removerAvaria(a.id);
      toast.success("Item removido");
      if (editAvariaId === a.id) limparProdutoAtual();
      qc.invalidateQueries({ queryKey: ["palete-itens", id] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao remover");
    }
  };

  // ============ Exportar Excel ============
  const exportarExcel = () => {
    if (!palete) return;
    if (itens.length === 0) {
      toast.error("Nenhum item para exportar");
      return;
    }
    const linhas = itens.map((a, i) => ({
      "#": i + 1,
      "Código": a.codigo ?? "",
      "SKU": a.sku ?? "",
      "EAN": a.ean ?? "",
      "DUN": a.dun ?? "",
      "Produto": a.produto ?? "",
      "Categoria": a.categoria ?? "",
      "Fornecedor": a.fornecedor ?? "",
      "Distribuição": Number(a.quantidade_aproveitavel ?? 0),
      "Descarte": Number(a.quantidade_descarte ?? 0),
      "Total": Number(a.quantidade_total ?? 0),
      "Motivo": a.motivo ?? "",
      "Observações": a.observacoes ?? "",
      "Registrado em": a.created_at ? formatDateTime(a.created_at) : "",
    }));
    const totalDist = itens.reduce((s, a) => s + Number(a.quantidade_aproveitavel ?? 0), 0);
    const totalDesc = itens.reduce((s, a) => s + Number(a.quantidade_descarte ?? 0), 0);
    const totalUnid = itens.reduce((s, a) => s + Number(a.quantidade_total ?? 0), 0);

    const wb = XLSX.utils.book_new();

    const cab: Array<Array<string | number>> = [
      ["Palete", palete.codigo],
      ["Status", PALETE_STATUS_LABEL[palete.status]],
      ["Responsável", palete.responsavel ?? ""],
      ["Loja(s) destino", palete.loja_destino ?? ""],
      [
        "Notas fiscais",
        (palete.notas_faturamento?.length
          ? palete.notas_faturamento.map((n) => `NF ${n.nf} → ${n.loja}`)
          : palete.notas_fiscais ?? []
        ).join(" | "),
      ],
      ["Criado em", formatDateTime(palete.created_at)],
      ["Exportado em", formatDateTime(new Date().toISOString())],
      [],
      ["Total de produtos", itens.length],
      ["Total unidades", totalUnid],
      ["Total distribuição", totalDist],
      ["Total descarte", totalDesc],
    ];
    // Aba principal: Itens (primeira aba = abre por padrão)
    const wsItens = XLSX.utils.json_to_sheet(linhas);
    // Linha de totais ao final
    XLSX.utils.sheet_add_aoa(
      wsItens,
      [["", "", "", "", "", "TOTAIS", "", "", totalDist, totalDesc, totalUnid, "", "", ""]],
      { origin: -1 },
    );
    wsItens["!cols"] = [
      { wch: 4 }, { wch: 14 }, { wch: 14 }, { wch: 16 }, { wch: 16 },
      { wch: 40 }, { wch: 18 }, { wch: 22 }, { wch: 14 }, { wch: 12 },
      { wch: 10 }, { wch: 24 }, { wch: 30 }, { wch: 18 },
    ];
    wsItens["!autofilter"] = { ref: `A1:N${linhas.length + 1}` };
    wsItens["!freeze"] = { xSplit: 0, ySplit: 1 } as never;
    XLSX.utils.book_append_sheet(wb, wsItens, "Produtos");

    const wsCab = XLSX.utils.aoa_to_sheet(cab);
    wsCab["!cols"] = [{ wch: 22 }, { wch: 60 }];
    XLSX.utils.book_append_sheet(wb, wsCab, "Resumo");

    const fname = `${palete.codigo}_${new Date().toISOString().slice(0, 10)}.xlsx`;
    XLSX.writeFile(wb, fname);
    toast.success(`Excel gerado com ${linhas.length} produto(s)`);
  };


  const [openFin, setOpenFin] = useState(false);
  const [nfRows, setNfRows] = useState<Array<{ nf: string; loja: string }>>([
    { nf: "", loja: "" },
  ]);
  const [dataExp, setDataExp] = useState(() => new Date().toISOString().slice(0, 10));
  const [obsFinais, setObsFinais] = useState("");
  const [finalizando, setFinalizando] = useState(false);

  const finalizarPalete = async () => {
    if (itens.length === 0) return toast.error("O palete está vazio");
    const pares = nfRows
      .map((r) => ({ nf: r.nf.trim(), loja: r.loja.trim() }))
      .filter((r) => r.nf || r.loja);
    if (pares.length === 0) return toast.error("Informe pelo menos uma NF e loja");
    for (const r of pares) {
      if (!r.nf) return toast.error("Há uma linha sem número de NF");
      if (!r.loja) return toast.error(`Informe a loja para a NF ${r.nf}`);
    }
    setFinalizando(true);
    try {
      await finalizar(id, {
        notas_faturamento: pares,
        data_expedicao: new Date(dataExp).toISOString(),
        transportadora: null,
        observacoes_finais: obsFinais.trim() || null,
      });
      qc.invalidateQueries({ queryKey: ["palete", id] });
      qc.invalidateQueries({ queryKey: ["paletes"] });
      toast.success("Palete expedido com sucesso");
      setOpenFin(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao finalizar");
    } finally {
      setFinalizando(false);
    }
  };

  // Cabeçalho (responsável, observacoes) editável em montagem
  const [respLocal, setRespLocal] = useState<string | null>(null);
  const [obsLocal, setObsLocal] = useState<string | null>(null);
  useEffect(() => {
    if (palete) {
      setRespLocal(palete.responsavel ?? "");
      setObsLocal(palete.observacoes ?? "");
    }
  }, [palete]);
  const salvarCabecalho = async () => {
    try {
      await atualizar(id, {
        responsavel: (respLocal ?? "").trim() || null,
        observacoes: (obsLocal ?? "").trim() || null,
      });
      qc.invalidateQueries({ queryKey: ["palete", id] });
      qc.invalidateQueries({ queryKey: ["paletes"] });
      toast.success("Palete atualizado");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao atualizar");
    }
  };

  const [confirmExcluir, setConfirmExcluir] = useState(false);
  const excluirPalete = async () => {
    try {
      await removerPalete(id);
      toast.success("Palete excluído");
      navigate({ to: "/paletes" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao excluir");
    }
  };

  if (loadingP || loadingI) {
    return (
      <div className="py-16 flex justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }
  if (!palete) {
    return (
      <div className="py-16 text-center text-muted-foreground">Palete não encontrado.</div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto pb-28 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Button asChild variant="ghost" size="sm" className="-ml-2 mb-1">
            <Link to="/paletes">
              <ArrowLeft className="h-4 w-4 mr-1" /> Paletes
            </Link>
          </Button>
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
              <Boxes className="h-6 w-6 text-primary" /> {palete.codigo}
            </h1>
            {palete.loja_destino && (
              <span className="inline-flex items-center gap-1.5 text-sm font-semibold px-2.5 py-1 rounded-md bg-primary/10 text-primary border border-primary/20">
                <Store className="h-3.5 w-3.5" /> {palete.loja_destino}
              </span>
            )}
            <span
              className={`text-xs font-medium px-2 py-1 rounded ${statusBadgeClasses(palete.status)}`}
            >
              {PALETE_STATUS_LABEL[palete.status]}
            </span>
          </div>
          <p className="text-xs text-muted-foreground mt-1">
            Criado em {formatDateTime(palete.created_at)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={exportarExcel} disabled={itens.length === 0}>
            <Download className="h-4 w-4 mr-1" /> Exportar Excel
          </Button>
          <Button variant="outline" size="sm" disabled title="Em breve">
            <FileSpreadsheet className="h-4 w-4 mr-1" /> Romaneio
          </Button>
          <Button variant="outline" size="sm" disabled title="Em breve">
            <Truck className="h-4 w-4 mr-1" /> Distribuição
          </Button>
          <Button variant="outline" size="sm" disabled title="Em breve">
            <Recycle className="h-4 w-4 mr-1" /> Descarte
          </Button>
          {emMontagem && (
            <Button variant="destructive" size="sm" onClick={() => setConfirmExcluir(true)}>
              <Trash2 className="h-4 w-4 mr-1" /> Excluir
            </Button>
          )}
        </div>
      </div>

      {/* Cabeçalho do palete */}
      <section className="rounded-xl border bg-card p-4 sm:p-5 shadow-sm">
        <h2 className="text-sm font-semibold uppercase tracking-wide mb-3">Informações do palete</h2>
        {emMontagem ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label className="text-xs uppercase text-muted-foreground">Responsável</Label>
              <Input
                value={respLocal ?? ""}
                onChange={(e) => setRespLocal(e.target.value)}
                onBlur={salvarCabecalho}
                placeholder="Ex: João"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs uppercase text-muted-foreground">Observações</Label>
              <Input
                value={obsLocal ?? ""}
                onChange={(e) => setObsLocal(e.target.value)}
                onBlur={salvarCabecalho}
                placeholder="Notas sobre este palete"
              />
            </div>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-sm">
            <InfoField icon={User} label="Responsável" value={palete.responsavel} />
            <InfoField
              icon={CalendarClock}
              label="Expedição"
              value={palete.data_expedicao ? formatDate(palete.data_expedicao) : null}
            />
            
            <InfoField icon={Store} label="Loja(s) destino" value={palete.loja_destino} />
            {palete.notas_faturamento && palete.notas_faturamento.length > 0 ? (
              <div className="sm:col-span-2 lg:col-span-4">
                <div className="text-xs uppercase text-muted-foreground flex items-center gap-1 mb-1.5">
                  <FileText className="h-3.5 w-3.5" /> Notas fiscais faturadas
                </div>
                <div className="flex flex-wrap gap-2">
                  {palete.notas_faturamento.map((n, i) => (
                    <div
                      key={i}
                      className="inline-flex items-center gap-2 rounded-md border border-border bg-muted/40 pl-2 pr-1 py-1 text-xs"
                    >
                      <span className="font-semibold">NF {n.nf}</span>
                      <span className="inline-flex items-center gap-1 rounded bg-primary/10 text-primary px-1.5 py-0.5 font-medium">
                        <Store className="h-3 w-3" />
                        {n.loja}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              palete.notas_fiscais?.length > 0 && (
                <InfoField
                  icon={FileText}
                  label="NF(s)"
                  value={palete.notas_fiscais.join(", ")}
                />
              )
            )}
            {palete.observacoes_finais && (
              <div className="sm:col-span-2 lg:col-span-4">
                <Label className="text-xs uppercase text-muted-foreground">Observações finais</Label>
                <p className="text-sm mt-1">{palete.observacoes_finais}</p>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Bipagem (apenas em montagem) */}
      {emMontagem ? (
        <section className="rounded-xl border bg-card p-4 sm:p-5 shadow-sm">
          <h2 className="text-sm font-semibold uppercase tracking-wide mb-3 flex items-center gap-2">
            <ScanLine className="h-4 w-4 text-primary" />
            {editAvariaId ? "Editar item" : "Bipar produto"}
          </h2>

          {!produto ? (
            <div className="space-y-2">
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <ScanLine className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground pointer-events-none" />
                  <Input
                    ref={scanRef}
                    value={termo}
                    onChange={(e) => setTermo(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        executarBusca();
                      }
                    }}
                    placeholder="Bipe EAN / DUN ou digite SKU / descrição"
                    autoComplete="off"
                    className="pl-10 h-12 text-base"
                  />
                </div>
                <Button onClick={() => executarBusca()} disabled={buscando || !termo.trim()} className="h-12">
                  {buscando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                </Button>
              </div>
              {resultados.length > 1 && (
                <ul className="border rounded-lg max-h-56 overflow-auto divide-y bg-background mt-2">
                  {resultados.map((p) => (
                    <li key={p.id}>
                      <button
                        type="button"
                        onClick={() => selecionarProduto(p)}
                        className="w-full text-left px-3 py-2 hover:bg-muted text-sm"
                      >
                        <div className="font-medium">{p.descricao}</div>
                        <div className="text-xs text-muted-foreground">
                          {p.sku && <>SKU {p.sku} · </>}
                          {p.ean && <>EAN {p.ean} · </>}
                          {p.categoria}
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-lg border-2 border-emerald-500/30 bg-emerald-500/5 p-3 flex items-start justify-between gap-3">
                <div className="min-w-0 flex items-start gap-2">
                  <Check className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold truncate">{produto.descricao}</div>
                    <div className="text-xs text-muted-foreground mt-0.5">
                      {produto.sku && <>SKU {produto.sku} · </>}
                      {produto.ean && <>EAN {produto.ean} · </>}
                      {produto.dun && <>DUN {produto.dun} · </>}
                      {produto.categoria ?? "Sem categoria"}
                    </div>
                    {fornecedorAtual && (
                      <div className="text-[11px] text-muted-foreground mt-0.5">
                        Fornecedor: <span className="font-medium">{fornecedorAtual}</span>
                      </div>
                    )}
                  </div>
                </div>
                <Button variant="ghost" size="sm" onClick={limparProdutoAtual}>
                  <X className="h-4 w-4" />
                </Button>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <QtyField
                  id="q-dist"
                  label="Distribuição"
                  icon={<Truck className="h-3.5 w-3.5" />}
                  value={qDist}
                  onChange={setQDist}
                  inputRef={distRef}
                  accent="emerald"
                />
                <QtyField
                  id="q-desc"
                  label="Descarte"
                  icon={<Recycle className="h-3.5 w-3.5" />}
                  value={qDesc}
                  onChange={setQDesc}
                  accent="destructive"
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && podeAdicionar) {
                      e.preventDefault();
                      adicionarOuSalvar();
                    }
                  }}
                />
                <div className="space-y-1.5">
                  <Label className="text-xs uppercase tracking-wide text-muted-foreground flex items-center gap-1">
                    <Package className="h-3.5 w-3.5" /> Total (auto)
                  </Label>
                  <div className="h-14 rounded-md border bg-muted/40 flex items-center justify-center text-2xl font-semibold tabular-nums">
                    {nTotal || 0}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs uppercase tracking-wide text-muted-foreground">
                  Observações do item (opcional)
                </Label>
                <Input value={obsItem} onChange={(e) => setObsItem(e.target.value)} />
              </div>

              <div className="flex items-center justify-between gap-2">
                <div className="text-xs text-muted-foreground flex items-center gap-1.5">
                  {nTotal > 0 ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      {nDist} distribuição + {nDesc} descarte = {nTotal} un.
                    </>
                  ) : (
                    <>
                      <AlertCircle className="h-3.5 w-3.5" /> Informe distribuição e/ou descarte
                    </>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {editAvariaId && (
                    <Button variant="ghost" size="sm" onClick={limparProdutoAtual}>
                      Cancelar
                    </Button>
                  )}
                  <Button onClick={adicionarOuSalvar} disabled={!podeAdicionar || saving} size="lg">
                    {saving ? (
                      <Loader2 className="h-4 w-4 animate-spin mr-1" />
                    ) : (
                      <Plus className="h-4 w-4 mr-1" />
                    )}
                    {editAvariaId ? "Salvar alteração" : "Adicionar ao palete"}
                  </Button>
                </div>
              </div>
            </div>
          )}
        </section>
      ) : (
        <div className="rounded-xl border border-dashed bg-muted/30 p-4 text-sm text-muted-foreground flex items-center gap-2">
          <Lock className="h-4 w-4" />
          Palete <strong className="mx-1">{PALETE_STATUS_LABEL[palete.status].toLowerCase()}</strong>
          — inclusão e edição de itens bloqueadas.
        </div>
      )}

      {/* Itens do palete */}
      <section className="rounded-xl border bg-card shadow-sm overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 border-b bg-muted/30">
          <h2 className="text-sm font-semibold uppercase tracking-wide">Itens do palete</h2>
          <div className="grid grid-cols-4 gap-2 text-center">
            <TotalPill label="Produtos" value={totais.produtos} tone="foreground" icon={<Package className="h-3.5 w-3.5" />} />
            <TotalPill label="Distribuição" value={totais.dist} tone="emerald" icon={<Truck className="h-3.5 w-3.5" />} />
            <TotalPill label="Descarte" value={totais.desc} tone="destructive" icon={<Recycle className="h-3.5 w-3.5" />} />
            <TotalPill label="Total un." value={totais.total} tone="primary" />
          </div>
        </div>

        {itens.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted-foreground">
            <Boxes className="h-8 w-8 mx-auto opacity-40 mb-2" />
            Palete vazio.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left border-b text-muted-foreground text-xs uppercase">
                  <th className="py-2 px-3 font-medium">EAN</th>
                  <th className="py-2 px-3 font-medium">SKU</th>
                  <th className="py-2 px-3 font-medium">Descrição</th>
                  <th className="py-2 px-3 font-medium">Fornecedor</th>
                  <th className="py-2 px-3 font-medium text-right">Distrib.</th>
                  <th className="py-2 px-3 font-medium text-right">Descarte</th>
                  <th className="py-2 px-3 font-medium text-right">Total</th>
                  <th className="py-2 px-3 font-medium">Obs.</th>
                  {emMontagem && <th className="py-2 px-3 font-medium text-right">Ações</th>}
                </tr>
              </thead>
              <tbody>
                {itens.map((it) => (
                  <tr
                    key={it.id}
                    className={cn(
                      "border-b last:border-0 hover:bg-muted/30",
                      editAvariaId === it.id && "bg-primary/5",
                    )}
                  >
                    <td className="py-2 px-3 tabular-nums text-xs">{it.ean ?? "—"}</td>
                    <td className="py-2 px-3 tabular-nums text-xs">{it.sku ?? "—"}</td>
                    <td className="py-2 px-3 max-w-[280px]">
                      <div className="font-medium truncate" title={it.produto}>
                        {it.produto}
                      </div>
                      {it.categoria && (
                        <div className="text-[11px] text-muted-foreground">{it.categoria}</div>
                      )}
                    </td>
                    <td className="py-2 px-3 text-muted-foreground truncate max-w-[160px]">
                      {it.fornecedor || "—"}
                    </td>
                    <td className="py-2 px-3 text-right tabular-nums text-emerald-700 dark:text-emerald-400 font-medium">
                      {it.quantidade_aproveitavel}
                    </td>
                    <td className="py-2 px-3 text-right tabular-nums text-destructive font-medium">
                      {it.quantidade_descarte}
                    </td>
                    <td className="py-2 px-3 text-right tabular-nums font-semibold">
                      {it.quantidade_total}
                    </td>
                    <td className="py-2 px-3 text-xs text-muted-foreground max-w-[180px] truncate">
                      {it.observacoes ?? ""}
                    </td>
                    {emMontagem && (
                      <td className="py-2 px-3 text-right">
                        <div className="inline-flex gap-1">
                          <Button size="sm" variant="ghost" onClick={() => editarItem(it)}>
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => excluirItem(it)}
                            className="text-destructive hover:text-destructive"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Rodapé fixo */}
      {emMontagem && (
        <div className="fixed bottom-0 left-0 right-0 z-30 border-t bg-background/95 backdrop-blur">
          <div className="max-w-6xl mx-auto flex items-center justify-between gap-3 px-4 py-3">
            <div className="text-xs text-muted-foreground truncate">
              {totais.produtos} produto(s) · {totais.total} unidade(s)
            </div>
            <Button size="lg" onClick={() => setOpenFin(true)} disabled={itens.length === 0}>
              <Check className="h-4 w-4 mr-2" /> Finalizar palete
            </Button>
          </div>
        </div>
      )}

      {/* Dialog finalizar */}
      <Dialog open={openFin} onOpenChange={setOpenFin}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Finalizar palete {palete.codigo}</DialogTitle>
            <DialogDescription>
              Informe a loja destino e as notas fiscais. Após confirmar o palete será expedido e
              não aceitará novos itens.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <Label>Notas fiscais e loja faturada *</Label>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setNfRows((r) => [...r, { nf: "", loja: "" }])}
                >
                  <Plus className="h-3.5 w-3.5 mr-1" /> Adicionar NF
                </Button>
              </div>
              <div className="space-y-2">
                {nfRows.map((row, i) => (
                  <div key={i} className="grid grid-cols-[1fr_1.4fr_auto] gap-2">
                    <Input
                      value={row.nf}
                      onChange={(e) =>
                        setNfRows((rs) =>
                          rs.map((r, idx) => (idx === i ? { ...r, nf: e.target.value } : r)),
                        )
                      }
                      placeholder="Nº da NF"
                    />
                    <Input
                      value={row.loja}
                      onChange={(e) =>
                        setNfRows((rs) =>
                          rs.map((r, idx) => (idx === i ? { ...r, loja: e.target.value } : r)),
                        )
                      }
                      placeholder="Loja faturada (ex: Loja 12 - Centro)"
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() =>
                        setNfRows((rs) => (rs.length === 1 ? rs : rs.filter((_, idx) => idx !== i)))
                      }
                      disabled={nfRows.length === 1}
                      aria-label="Remover NF"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Data da expedição</Label>
              <Input type="date" value={dataExp} onChange={(e) => setDataExp(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Observações finais</Label>
              <Textarea
                rows={2}
                value={obsFinais}
                onChange={(e) => setObsFinais(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpenFin(false)}>
              Cancelar
            </Button>
            <Button onClick={finalizarPalete} disabled={finalizando}>
              {finalizando ? (
                <Loader2 className="h-4 w-4 animate-spin mr-1" />
              ) : (
                <Check className="h-4 w-4 mr-1" />
              )}
              Confirmar expedição
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmExcluir} onOpenChange={setConfirmExcluir}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir palete?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta ação remove o palete e todos os {itens.length} item(ns) vinculado(s). Não pode
              ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={excluirPalete}>Excluir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function InfoField({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string | null;
}) {
  return (
    <div>
      <div className="text-xs uppercase text-muted-foreground flex items-center gap-1">
        <Icon className="h-3.5 w-3.5" /> {label}
      </div>
      <div className="text-sm font-medium mt-0.5">{value || "—"}</div>
    </div>
  );
}

function TotalPill({
  label,
  value,
  tone,
  icon,
}: {
  label: string;
  value: number;
  tone: "foreground" | "emerald" | "destructive" | "primary";
  icon?: React.ReactNode;
}) {
  const cls =
    tone === "emerald"
      ? "text-emerald-700 dark:text-emerald-400"
      : tone === "destructive"
        ? "text-destructive"
        : tone === "primary"
          ? "text-primary"
          : "text-foreground";
  return (
    <div className="rounded-lg border bg-background px-3 py-1.5 min-w-[80px]">
      <div className="text-[10px] uppercase tracking-wide text-muted-foreground flex items-center justify-center gap-1">
        {icon}
        {label}
      </div>
      <div className={cn("text-base font-bold tabular-nums leading-tight", cls)}>{value}</div>
    </div>
  );
}

function QtyField({
  id,
  label,
  icon,
  value,
  onChange,
  inputRef,
  onKeyDown,
  accent,
}: {
  id: string;
  label: string;
  icon?: React.ReactNode;
  value: string;
  onChange: (v: string) => void;
  inputRef?: React.RefObject<HTMLInputElement | null>;
  onKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  accent: "emerald" | "destructive";
}) {
  const accentCls =
    accent === "emerald" ? "text-emerald-600 dark:text-emerald-400" : "text-destructive";
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className={cn("text-xs uppercase tracking-wide flex items-center gap-1", accentCls)}>
        {icon}
        {label}
      </Label>
      <Input
        id={id}
        ref={inputRef}
        inputMode="decimal"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onFocus={(e) => e.currentTarget.select()}
        onKeyDown={onKeyDown}
        placeholder="0"
        className={cn("h-14 text-2xl font-semibold text-center tabular-nums", accentCls)}
      />
    </div>
  );
}
