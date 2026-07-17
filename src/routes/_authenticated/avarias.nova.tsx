import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowLeft,
  Loader2,
  PackageX,
  ScanLine,
  Check,
  Search,
  AlertCircle,
  Plus,
  Trash2,
  Pencil,
  X,
  Truck,
  Recycle,
  Package,
} from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import {
  criarComProduto,
  ORIGEM_LABEL,
  ORIGEM_ORDER,
  DESTINO_LABEL,
  DESTINO_ORDER,
  type AvariaOrigem,
  type AvariaDestino,
} from "@/services/avarias.service";
import {
  buscarProdutos,
  conciliarFornecedor,
  type ProdutoCatalogo,
} from "@/services/catalogo.service";

export const Route = createFileRoute("/_authenticated/avarias/nova")({
  head: () => ({ meta: [{ title: "Novo lote — Troca e Avaria" }] }),
  component: NovaAvariaPage,
});

const MOTIVOS_FREQUENTES = [
  "Embalagem violada",
  "Produto vencido",
  "Quebrado",
  "Amassado",
  "Vazamento",
  "Divergência de lote",
];

type LoteItem = {
  uid: string;
  produto: ProdutoCatalogo;
  fornecedor: string;
  distribuicao: number;
  descarte: number;
};

function NovaAvariaPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();

  // Configurações do lote (aplicadas a todos os itens gravados)
  const [origem, setOrigem] = useState<AvariaOrigem>("cd");
  const [destino, setDestino] = useState<AvariaDestino>("aguardando_definicao");
  const [motivo, setMotivo] = useState("");
  const [responsavel, setResponsavel] = useState("");
  const [observacoes, setObservacoes] = useState("");

  // Bipagem
  const [termo, setTermo] = useState("");
  const [buscando, setBuscando] = useState(false);
  const [resultados, setResultados] = useState<ProdutoCatalogo[]>([]);
  const [produto, setProduto] = useState<ProdutoCatalogo | null>(null);
  const [fornecedorAtual, setFornecedorAtual] = useState<string>("");
  const [qDist, setQDist] = useState("");
  const [qDesc, setQDesc] = useState("");
  const [editUid, setEditUid] = useState<string | null>(null);

  const scanRef = useRef<HTMLInputElement | null>(null);
  const distRef = useRef<HTMLInputElement | null>(null);

  // Lote
  const [itens, setItens] = useState<LoteItem[]>([]);
  const [savingLote, setSavingLote] = useState(false);

  useEffect(() => {
    scanRef.current?.focus();
  }, []);

  const parseNum = (v: string): number => {
    if (!v.trim()) return 0;
    const n = Number(v.replace(",", "."));
    return Number.isFinite(n) ? n : 0;
  };

  const nDist = parseNum(qDist);
  const nDesc = parseNum(qDesc);
  const nTotal = nDist + nDesc;
  const podeAdicionar = !!produto && nTotal > 0 && nDist >= 0 && nDesc >= 0;

  const executarBusca = async (raw?: string) => {
    const t = (raw ?? termo).trim();
    if (!t) return;
    setBuscando(true);
    try {
      const res = await buscarProdutos(t, 15);
      setResultados(res);
      if (res.length === 1) await selecionarProduto(res[0]);
      else if (res.length === 0) {
        toast.error("Produto não encontrado no catálogo");
      }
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
    if (p.fornecedor_id || p.nome_fornecedor_origem) {
      try {
        const { fornecedor_id } = await conciliarFornecedor({
          nomeOrigem: p.nome_fornecedor_origem,
          codigoOrigem: p.codigo_fornecedor_origem,
        });
        const id = p.fornecedor_id ?? fornecedor_id;
        if (id) {
          const { data } = await supabase
            .from("fornecedores")
            .select("nome")
            .eq("id", id)
            .maybeSingle();
          const row = data as unknown as { nome: string } | null;
          if (row?.nome) forn = row.nome;
        }
        if (!forn && p.nome_fornecedor_origem) forn = p.nome_fornecedor_origem;
      } catch {
        forn = p.nome_fornecedor_origem ?? "";
      }
    }
    setFornecedorAtual(forn);
    setTimeout(() => distRef.current?.focus(), 50);
  };

  const limparProdutoAtual = () => {
    setProduto(null);
    setFornecedorAtual("");
    setQDist("");
    setQDesc("");
    setResultados([]);
    setTermo("");
    setEditUid(null);
    setTimeout(() => scanRef.current?.focus(), 20);
  };

  const adicionarAoLote = () => {
    if (!produto) return toast.error("Bipe um produto antes de adicionar");
    if (nTotal <= 0) return toast.error("Informe as quantidades");
    if (editUid) {
      setItens((prev) =>
        prev.map((it) =>
          it.uid === editUid
            ? { ...it, produto, fornecedor: fornecedorAtual, distribuicao: nDist, descarte: nDesc }
            : it,
        ),
      );
      toast.success("Item atualizado no lote");
    } else {
      setItens((prev) => [
        ...prev,
        {
          uid: crypto.randomUUID(),
          produto,
          fornecedor: fornecedorAtual,
          distribuicao: nDist,
          descarte: nDesc,
        },
      ]);
      toast.success(`${produto.descricao.slice(0, 40)} adicionado`);
    }
    limparProdutoAtual();
  };

  const editarItem = (it: LoteItem) => {
    setProduto(it.produto);
    setFornecedorAtual(it.fornecedor);
    setQDist(String(it.distribuicao));
    setQDesc(String(it.descarte));
    setEditUid(it.uid);
    setTimeout(() => distRef.current?.focus(), 20);
  };

  const removerItem = (uid: string) => {
    setItens((prev) => prev.filter((it) => it.uid !== uid));
    if (editUid === uid) limparProdutoAtual();
  };

  const totais = useMemo(() => {
    let dist = 0;
    let desc = 0;
    for (const it of itens) {
      dist += it.distribuicao;
      desc += it.descarte;
    }
    return { produtos: itens.length, dist, desc, total: dist + desc };
  }, [itens]);

  const finalizarLote = async () => {
    if (itens.length === 0) return toast.error("Adicione ao menos um item ao lote");
    setSavingLote(true);
    const loteId = crypto.randomUUID();
    let salvos = 0;
    let falhas = 0;
    try {
      const { data: userData } = await supabase.auth.getUser();
      const userId = userData.user?.id;
      if (!userId) throw new Error("Sessão expirada");

      for (const it of itens) {
        try {
          await criarComProduto({
            userId,
            produto: it.produto,
            fornecedor: it.fornecedor || "—",
            quantidade_total: it.distribuicao + it.descarte,
            quantidade_aproveitavel: it.distribuicao,
            quantidade_descarte: it.descarte,
            origem,
            destino_previsto: destino,
            motivo: motivo.trim() || null,
            observacoes: observacoes.trim() || null,
            responsavel: responsavel.trim() || null,
            lote_id: loteId,
          });
          salvos++;
        } catch (err) {
          console.error(err);
          falhas++;
        }
      }

      qc.invalidateQueries({ queryKey: ["avarias"] });
      if (falhas === 0) {
        toast.success(`Lote finalizado: ${salvos} item(ns) gravado(s)`);
        navigate({ to: "/avarias" });
      } else {
        toast.warning(`Lote parcial: ${salvos} gravado(s), ${falhas} falha(s)`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao finalizar lote");
    } finally {
      setSavingLote(false);
    }
  };

  // Atalho: Enter na quantidade de descarte adiciona ao lote
  const onDescKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      if (podeAdicionar) adicionarAoLote();
    }
  };

  return (
    <div className="max-w-5xl mx-auto pb-28 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <Button asChild variant="ghost" size="sm" className="mb-1 -ml-2">
            <Link to="/avarias">
              <ArrowLeft className="h-4 w-4 mr-1" /> Ocorrências
            </Link>
          </Button>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight flex items-center gap-2">
            <PackageX className="h-6 w-6 text-primary" /> Novo lote de troca e avaria
          </h1>
          <p className="text-xs text-muted-foreground mt-1">
            Bipe os produtos, informe distribuição e descarte, depois finalize o lote.
          </p>
        </div>
      </div>

      {/* Configurações do lote */}
      <section className="rounded-xl border bg-card p-4 sm:p-5 shadow-sm">
        <h2 className="text-sm font-semibold uppercase tracking-wide mb-3">
          Configurações do lote
        </h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1.5">
            <Label className="text-xs uppercase tracking-wide text-muted-foreground">
              Origem
            </Label>
            <Select value={origem} onValueChange={(v) => setOrigem(v as AvariaOrigem)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {ORIGEM_ORDER.map((o) => (
                  <SelectItem key={o} value={o}>{ORIGEM_LABEL[o]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs uppercase tracking-wide text-muted-foreground">
              Destino previsto
            </Label>
            <Select value={destino} onValueChange={(v) => setDestino(v as AvariaDestino)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {DESTINO_ORDER.map((d) => (
                  <SelectItem key={d} value={d}>{DESTINO_LABEL[d]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="lote-motivo" className="text-xs uppercase tracking-wide text-muted-foreground">
              Motivo padrão
            </Label>
            <Input
              id="lote-motivo"
              list="lote-motivos"
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              placeholder="Ex: Embalagem violada"
            />
            <datalist id="lote-motivos">
              {MOTIVOS_FREQUENTES.map((m) => (
                <option key={m} value={m} />
              ))}
            </datalist>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="lote-resp" className="text-xs uppercase tracking-wide text-muted-foreground">
              Responsável
            </Label>
            <Input
              id="lote-resp"
              value={responsavel}
              onChange={(e) => setResponsavel(e.target.value)}
              placeholder="Ex: João"
            />
          </div>
        </div>
        <div className="mt-3 space-y-1.5">
          <Label htmlFor="lote-obs" className="text-xs uppercase tracking-wide text-muted-foreground">
            Observações do lote
          </Label>
          <Textarea
            id="lote-obs"
            rows={2}
            value={observacoes}
            onChange={(e) => setObservacoes(e.target.value)}
          />
        </div>
      </section>

      {/* Bipagem */}
      <section className="rounded-xl border bg-card p-4 sm:p-5 shadow-sm">
        <h2 className="text-sm font-semibold uppercase tracking-wide mb-3 flex items-center gap-2">
          <ScanLine className="h-4 w-4 text-primary" />
          {editUid ? "Editar item do lote" : "Bipar produto"}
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
              <Button
                type="button"
                onClick={() => executarBusca()}
                disabled={buscando || !termo.trim()}
                className="h-12"
              >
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
              <Button type="button" variant="ghost" size="sm" onClick={limparProdutoAtual}>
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
                onKeyDown={onDescKeyDown}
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

            <div className="flex items-center justify-between gap-2">
              <div className="text-xs text-muted-foreground flex items-center gap-1.5">
                {nTotal > 0 ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                    {nDist} distribuição + {nDesc} descarte = {nTotal} unidades
                  </>
                ) : (
                  <>
                    <AlertCircle className="h-3.5 w-3.5" />
                    Informe distribuição e/ou descarte
                  </>
                )}
              </div>
              <div className="flex items-center gap-2">
                {editUid && (
                  <Button type="button" variant="ghost" size="sm" onClick={limparProdutoAtual}>
                    Cancelar edição
                  </Button>
                )}
                <Button
                  type="button"
                  onClick={adicionarAoLote}
                  disabled={!podeAdicionar}
                  size="lg"
                >
                  <Plus className="h-4 w-4 mr-1" />
                  {editUid ? "Salvar alteração" : "Adicionar ao lote"}
                </Button>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Lote atual */}
      <section className="rounded-xl border bg-card shadow-sm overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5 border-b bg-muted/30">
          <div>
            <h2 className="text-sm font-semibold uppercase tracking-wide">Itens do lote</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Edite ou remova antes de finalizar. A gravação só ocorre em "Finalizar lote".
            </p>
          </div>
          <div className="grid grid-cols-4 gap-3 text-center">
            <TotalPill label="Produtos" value={totais.produtos} tone="foreground" icon={<Package className="h-3.5 w-3.5" />} />
            <TotalPill label="Distribuição" value={totais.dist} tone="emerald" icon={<Truck className="h-3.5 w-3.5" />} />
            <TotalPill label="Descarte" value={totais.desc} tone="destructive" icon={<Recycle className="h-3.5 w-3.5" />} />
            <TotalPill label="Total un." value={totais.total} tone="primary" />
          </div>
        </div>

        {itens.length === 0 ? (
          <div className="p-8 text-center text-sm text-muted-foreground">
            <PackageX className="h-8 w-8 mx-auto opacity-40 mb-2" />
            Nenhum item no lote. Bipe um produto acima para começar.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left border-b text-muted-foreground text-xs uppercase">
                  <th className="py-2 px-3 font-medium">Produto</th>
                  <th className="py-2 px-3 font-medium">Fornecedor</th>
                  <th className="py-2 px-3 font-medium text-right">Distribuição</th>
                  <th className="py-2 px-3 font-medium text-right">Descarte</th>
                  <th className="py-2 px-3 font-medium text-right">Total</th>
                  <th className="py-2 px-3 font-medium text-right">Ações</th>
                </tr>
              </thead>
              <tbody>
                {itens.map((it) => (
                  <tr
                    key={it.uid}
                    className={cn(
                      "border-b last:border-0 hover:bg-muted/30",
                      editUid === it.uid && "bg-primary/5",
                    )}
                  >
                    <td className="py-2 px-3 max-w-[320px]">
                      <div className="font-medium truncate" title={it.produto.descricao}>
                        {it.produto.descricao}
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        {it.produto.sku && <>SKU {it.produto.sku}</>}
                        {it.produto.ean && <> · EAN {it.produto.ean}</>}
                      </div>
                    </td>
                    <td className="py-2 px-3 text-muted-foreground truncate max-w-[180px]">
                      {it.fornecedor || "—"}
                    </td>
                    <td className="py-2 px-3 text-right tabular-nums text-emerald-700 dark:text-emerald-400 font-medium">
                      {it.distribuicao}
                    </td>
                    <td className="py-2 px-3 text-right tabular-nums text-destructive font-medium">
                      {it.descarte}
                    </td>
                    <td className="py-2 px-3 text-right tabular-nums font-semibold">
                      {it.distribuicao + it.descarte}
                    </td>
                    <td className="py-2 px-3 text-right">
                      <div className="inline-flex gap-1">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => editarItem(it)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => removerItem(it.uid)}
                          className="text-destructive hover:text-destructive"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Rodapé fixo */}
      <div className="fixed bottom-0 left-0 right-0 z-30 border-t bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-3 px-4 py-3">
          <div className="text-xs text-muted-foreground min-w-0 truncate">
            {itens.length === 0
              ? "Adicione itens ao lote para finalizar"
              : `${itens.length} produto(s) · ${totais.total} unidade(s) prontas para gravar`}
          </div>
          <div className="flex items-center gap-2">
            <Button asChild type="button" variant="ghost" size="sm">
              <Link to="/avarias">Cancelar</Link>
            </Button>
            <Button
              type="button"
              onClick={finalizarLote}
              disabled={itens.length === 0 || savingLote}
              size="lg"
            >
              {savingLote ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" /> Gravando lote…
                </>
              ) : (
                <>
                  <Check className="h-4 w-4 mr-2" /> Finalizar lote
                </>
              )}
            </Button>
          </div>
        </div>
      </div>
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
    <div className="rounded-lg border bg-background px-3 py-2 min-w-[90px]">
      <div className="text-[10px] uppercase tracking-wide text-muted-foreground flex items-center justify-center gap-1">
        {icon}
        {label}
      </div>
      <div className={cn("text-lg font-bold tabular-nums leading-tight", cls)}>{value}</div>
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
    accent === "emerald"
      ? "text-emerald-600 dark:text-emerald-400"
      : "text-destructive";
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
