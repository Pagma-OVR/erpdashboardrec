import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowLeft,
  Loader2,
  PackageX,
  ScanLine,
  Upload,
  X,
  Check,
  Search,
  AlertCircle,
  ChevronDown,
  Camera,
  Keyboard,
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
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { cn } from "@/lib/utils";
import {
  criarComProduto,
  adicionarFoto,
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
import { listarFornecedores, normalizarFornecedor } from "@/lib/notas";

export const Route = createFileRoute("/_authenticated/avarias/nova")({
  head: () => ({ meta: [{ title: "Nova ocorrência — Troca e Avaria" }] }),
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

function NovaAvariaPage() {
  const qc = useQueryClient();
  const navigate = useNavigate();

  // Bipagem / busca de produto
  const [termo, setTermo] = useState("");
  const [buscando, setBuscando] = useState(false);
  const [resultados, setResultados] = useState<ProdutoCatalogo[]>([]);
  const [produto, setProduto] = useState<ProdutoCatalogo | null>(null);
  const [manual, setManual] = useState(false);
  const [produtoManualNome, setProdutoManualNome] = useState("");
  const [produtoManualCodigo, setProdutoManualCodigo] = useState("");
  const scanRef = useRef<HTMLInputElement | null>(null);
  const totalRef = useRef<HTMLInputElement | null>(null);
  const apRef = useRef<HTMLInputElement | null>(null);
  const descRef = useRef<HTMLInputElement | null>(null);
  const motivoRef = useRef<HTMLInputElement | null>(null);

  const [fornecedor, setFornecedor] = useState("");
  const [origem, setOrigem] = useState<AvariaOrigem>("cd");
  const [destino, setDestino] = useState<AvariaDestino>("aguardando_definicao");
  const [motivo, setMotivo] = useState("");
  const [observacoes, setObservacoes] = useState("");
  const [responsavel, setResponsavel] = useState("");
  const [qTotal, setQTotal] = useState("");
  const [qAp, setQAp] = useState("");
  const [qDesc, setQDesc] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);
  const [detalhesAbertos, setDetalhesAbertos] = useState(false);

  const { data: fornecedores = [] } = useQuery({
    queryKey: ["fornecedores"],
    queryFn: listarFornecedores,
    staleTime: 60_000,
  });

  useEffect(() => {
    scanRef.current?.focus();
  }, []);

  const parseNum = (v: string): number => {
    if (!v.trim()) return 0;
    const n = Number(v.replace(",", "."));
    return Number.isFinite(n) ? n : 0;
  };

  const nTotal = parseNum(qTotal);
  const nAp = parseNum(qAp);
  const nDesc = parseNum(qDesc);
  const quantidadesOk = useMemo(() => {
    if (nTotal <= 0) return false;
    if (nAp < 0 || nDesc < 0) return false;
    return Math.abs(nAp + nDesc - nTotal) < 0.0001;
  }, [nTotal, nAp, nDesc]);
  const diff = nAp + nDesc - nTotal;

  const podeSalvar =
    (!!produto || (manual && produtoManualNome.trim().length > 0)) &&
    fornecedor.trim().length > 0 &&
    quantidadesOk &&
    !saving;

  const executarBusca = async (raw?: string) => {
    const t = (raw ?? termo).trim();
    if (!t) return;
    setBuscando(true);
    try {
      const res = await buscarProdutos(t, 15);
      setResultados(res);
      if (res.length === 1) await selecionarProduto(res[0]);
      else if (res.length === 0) {
        toast.info("Produto não encontrado. Você pode cadastrar manualmente.");
        setManual(true);
        setProdutoManualNome(t);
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
    setManual(false);
    if (p.fornecedor_id || p.nome_fornecedor_origem) {
      const { fornecedor_id } = await conciliarFornecedor({
        nomeOrigem: p.nome_fornecedor_origem,
        codigoOrigem: p.codigo_fornecedor_origem,
      });
      const id = p.fornecedor_id ?? fornecedor_id;
      if (id) {
        const { data } = await supabase.from("fornecedores").select("nome").eq("id", id).maybeSingle();
        const row = data as unknown as { nome: string } | null;
        if (row?.nome) setFornecedor(row.nome);
      } else if (p.nome_fornecedor_origem) {
        setFornecedor(p.nome_fornecedor_origem);
      }
    }
    // Salto para próximo campo crítico
    setTimeout(() => totalRef.current?.focus(), 50);
  };

  const limparProduto = () => {
    setProduto(null);
    setManual(false);
    setProdutoManualNome("");
    setProdutoManualCodigo("");
    setTermo("");
    setTimeout(() => scanRef.current?.focus(), 20);
  };

  const onFileSelect = (list: FileList | null) => {
    if (!list) return;
    const arr = Array.from(list).filter((f) => f.size <= 20 * 1024 * 1024);
    if (arr.length !== list.length) toast.warning("Ignorados arquivos maiores que 20 MB");
    setFiles((prev) => [...prev, ...arr]);
  };

  const onSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!produto && !manual) return toast.error("Bipe ou selecione um produto");
    if (manual && !produtoManualNome.trim()) return toast.error("Informe o nome do produto");
    if (!fornecedor.trim()) return toast.error("Informe o fornecedor");
    if (!quantidadesOk)
      return toast.error("Quantidades inconsistentes: Total deve ser Aproveitável + Descarte");
    setSaving(true);
    try {
      const { data: userData } = await supabase.auth.getUser();
      const userId = userData.user?.id;
      if (!userId) throw new Error("Sessão expirada");
      const canonical =
        fornecedores.find(
          (f) => normalizarFornecedor(f) === normalizarFornecedor(fornecedor),
        ) ?? fornecedor.trim().replace(/\s+/g, " ");

      const avaria = await criarComProduto({
        userId,
        produto,
        produtoManual: manual
          ? { nome: produtoManualNome.trim(), codigo: produtoManualCodigo.trim() || null }
          : undefined,
        fornecedor: canonical,
        quantidade_total: nTotal,
        quantidade_aproveitavel: nAp,
        quantidade_descarte: nDesc,
        origem,
        destino_previsto: destino,
        motivo: motivo.trim() || null,
        observacoes: observacoes.trim() || null,
        responsavel: responsavel.trim() || null,
      });

      for (const file of files) {
        try {
          await adicionarFoto({ avariaId: avaria.id, userId, file });
        } catch (err) {
          console.error(err);
          toast.error(`Falha ao enviar foto ${file.name}`);
        }
      }

      toast.success("Ocorrência registrada");
      qc.invalidateQueries({ queryKey: ["avarias"] });
      navigate({ to: "/avarias/$id", params: { id: avaria.id } });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao registrar");
    } finally {
      setSaving(false);
    }
  };

  // Atalhos globais: Ctrl/Cmd+Enter = salvar; Esc quando produto = trocar
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        if (podeSalvar) onSubmit();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  });

  // Autocalcular Descarte quando Total e Aproveitável forem preenchidos
  const handleApBlur = () => {
    if (qTotal && qAp && !qDesc) {
      const d = nTotal - nAp;
      if (d >= 0) setQDesc(String(d));
    }
  };

  return (
    <div className="max-w-2xl mx-auto pb-28">
      {/* Header enxuto */}
      <div className="flex items-center justify-between mb-4">
        <div>
          <Button asChild variant="ghost" size="sm" className="mb-1 -ml-2">
            <Link to="/avarias">
              <ArrowLeft className="h-4 w-4 mr-1" /> Ocorrências
            </Link>
          </Button>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight flex items-center gap-2">
            <PackageX className="h-6 w-6 text-primary" /> Nova ocorrência
          </h1>
        </div>
        <div className="hidden sm:flex items-center gap-1.5 text-xs text-muted-foreground">
          <Keyboard className="h-3.5 w-3.5" />
          <kbd className="px-1.5 py-0.5 rounded border bg-muted font-mono text-[10px]">Ctrl</kbd>
          +
          <kbd className="px-1.5 py-0.5 rounded border bg-muted font-mono text-[10px]">Enter</kbd>
          <span>para salvar</span>
        </div>
      </div>

      <form onSubmit={onSubmit} className="space-y-4">
        {/* PASSO 1 — Produto */}
        <Section
          step={1}
          title="Produto"
          done={!!produto || (manual && !!produtoManualNome.trim())}
        >
          {!produto && !manual ? (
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
              <button
                type="button"
                onClick={() => {
                  setManual(true);
                  setProdutoManualNome(termo);
                }}
                className="text-xs text-muted-foreground hover:text-foreground underline"
              >
                Produto não está no catálogo? Cadastrar manualmente
              </button>
            </div>
          ) : null}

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

          {produto && (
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
                </div>
              </div>
              <Button type="button" variant="ghost" size="sm" onClick={limparProduto}>
                Trocar
              </Button>
            </div>
          )}

          {manual && (
            <div className="rounded-lg border bg-muted/40 p-3 space-y-2">
              <div className="text-xs text-muted-foreground">
                Cadastro manual — não altera o catálogo
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <Input
                  value={produtoManualNome}
                  onChange={(e) => setProdutoManualNome(e.target.value)}
                  placeholder="Nome do produto"
                />
                <Input
                  value={produtoManualCodigo}
                  onChange={(e) => setProdutoManualCodigo(e.target.value)}
                  placeholder="Código (opcional)"
                />
              </div>
              <Button type="button" variant="ghost" size="sm" onClick={limparProduto}>
                Voltar para bipagem
              </Button>
            </div>
          )}

          {/* Fornecedor - inline com produto */}
          {(produto || manual) && (
            <div className="space-y-1.5 pt-2">
              <Label htmlFor="a-forn" className="text-xs uppercase tracking-wide text-muted-foreground">
                Fornecedor <span className="text-destructive">*</span>
              </Label>
              <Input
                id="a-forn"
                list="avarias-fornecedores"
                value={fornecedor}
                onChange={(e) => setFornecedor(e.target.value)}
                required
                maxLength={200}
                placeholder="Selecione ou digite"
                autoComplete="off"
              />
              <datalist id="avarias-fornecedores">
                {fornecedores.map((f) => (
                  <option key={f} value={f} />
                ))}
              </datalist>
            </div>
          )}
        </Section>

        {/* PASSO 2 — Quantidades */}
        <Section
          step={2}
          title="Quantidades"
          done={quantidadesOk}
          disabled={!produto && !manual}
        >
          <div className="grid gap-3 sm:grid-cols-3">
            <QtyField
              id="a-qt-total"
              label="Total"
              value={qTotal}
              onChange={setQTotal}
              inputRef={totalRef}
              onEnter={() => apRef.current?.focus()}
              accent="foreground"
            />
            <QtyField
              id="a-qt-ap"
              label="Aproveitável"
              value={qAp}
              onChange={setQAp}
              inputRef={apRef}
              onEnter={() => descRef.current?.focus()}
              onBlur={handleApBlur}
              accent="emerald"
            />
            <QtyField
              id="a-qt-desc"
              label="Descarte"
              value={qDesc}
              onChange={setQDesc}
              inputRef={descRef}
              onEnter={() => motivoRef.current?.focus()}
              accent="destructive"
            />
          </div>
          {nTotal > 0 && (
            <div
              className={cn(
                "mt-2 flex items-center gap-2 text-xs rounded-md px-3 py-2",
                quantidadesOk
                  ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                  : "bg-destructive/10 text-destructive",
              )}
            >
              {quantidadesOk ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  Total confere: {nAp} aproveitável + {nDesc} descarte = {nTotal}
                </>
              ) : (
                <>
                  <AlertCircle className="h-3.5 w-3.5" />
                  {diff > 0
                    ? `Sobrando ${diff.toLocaleString("pt-BR")} — reduza aproveitável ou descarte`
                    : `Faltam ${Math.abs(diff).toLocaleString("pt-BR")} — o total não bate`}
                </>
              )}
            </div>
          )}
        </Section>

        {/* PASSO 3 — Motivo / Destino */}
        <Section
          step={3}
          title="Motivo e destino"
          done={motivo.trim().length > 0}
          disabled={!quantidadesOk}
        >
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="a-motivo" className="text-xs uppercase tracking-wide text-muted-foreground">
                Motivo
              </Label>
              <Input
                id="a-motivo"
                ref={motivoRef}
                list="avarias-motivos"
                value={motivo}
                onChange={(e) => setMotivo(e.target.value)}
                placeholder="Ex: Embalagem violada"
                maxLength={200}
              />
              <datalist id="avarias-motivos">
                {MOTIVOS_FREQUENTES.map((m) => (
                  <option key={m} value={m} />
                ))}
              </datalist>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {MOTIVOS_FREQUENTES.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMotivo(m)}
                    className={cn(
                      "text-xs px-2.5 py-1 rounded-full border transition-colors",
                      motivo === m
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-background hover:bg-muted border-border text-muted-foreground",
                    )}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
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
            </div>
          </div>
        </Section>

        {/* Detalhes adicionais — colapsados por padrão */}
        <Collapsible open={detalhesAbertos} onOpenChange={setDetalhesAbertos}>
          <CollapsibleTrigger asChild>
            <button
              type="button"
              className="w-full flex items-center justify-between rounded-lg border bg-card px-4 py-3 text-sm font-medium hover:bg-muted/50 transition-colors"
            >
              <span className="flex items-center gap-2">
                <ChevronDown
                  className={cn(
                    "h-4 w-4 transition-transform",
                    detalhesAbertos && "rotate-180",
                  )}
                />
                Detalhes adicionais
                {(responsavel || observacoes || files.length > 0) && (
                  <span className="text-xs font-normal text-muted-foreground">
                    ·{" "}
                    {[
                      responsavel && "responsável",
                      observacoes && "obs.",
                      files.length > 0 && `${files.length} foto${files.length > 1 ? "s" : ""}`,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                )}
              </span>
              <span className="text-xs text-muted-foreground">opcional</span>
            </button>
          </CollapsibleTrigger>
          <CollapsibleContent className="pt-3">
            <div className="rounded-lg border bg-card p-4 space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="a-resp" className="text-xs uppercase tracking-wide text-muted-foreground">
                  Responsável
                </Label>
                <Input
                  id="a-resp"
                  value={responsavel}
                  onChange={(e) => setResponsavel(e.target.value)}
                  placeholder="Ex: João"
                  maxLength={120}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="a-obs" className="text-xs uppercase tracking-wide text-muted-foreground">
                  Observações
                </Label>
                <Textarea
                  id="a-obs"
                  value={observacoes}
                  onChange={(e) => setObservacoes(e.target.value)}
                  rows={3}
                  maxLength={2000}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs uppercase tracking-wide text-muted-foreground">
                  Fotos
                </Label>
                <label
                  htmlFor="a-fotos"
                  className="flex items-center justify-center gap-2 h-20 rounded-lg border border-dashed cursor-pointer hover:bg-muted/40 text-sm text-muted-foreground"
                >
                  <Camera className="h-4 w-4" />
                  <Upload className="h-4 w-4" /> Adicionar fotos
                </label>
                <input
                  id="a-fotos"
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => onFileSelect(e.target.files)}
                />
                {files.length > 0 && (
                  <ul className="grid gap-2 grid-cols-2 sm:grid-cols-3 mt-2">
                    {files.map((f, i) => (
                      <li
                        key={i}
                        className="flex items-center gap-2 rounded border p-2 text-xs bg-background"
                      >
                        <span className="truncate flex-1" title={f.name}>{f.name}</span>
                        <button
                          type="button"
                          onClick={() => setFiles(files.filter((_, ix) => ix !== i))}
                          className="p-1 hover:text-destructive"
                          aria-label="Remover"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </CollapsibleContent>
        </Collapsible>
      </form>

      {/* Rodapé fixo com ação primária */}
      <div className="fixed bottom-0 left-0 right-0 z-30 border-t bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
        <div className="max-w-2xl mx-auto flex items-center justify-between gap-3 px-4 py-3">
          <div className="text-xs text-muted-foreground min-w-0 truncate">
            {!produto && !manual
              ? "Comece bipando o produto"
              : !quantidadesOk
                ? "Ajuste as quantidades para continuar"
                : "Pronto para registrar"}
          </div>
          <div className="flex items-center gap-2">
            <Button asChild type="button" variant="ghost" size="sm">
              <Link to="/avarias">Cancelar</Link>
            </Button>
            <Button type="button" onClick={() => onSubmit()} disabled={!podeSalvar} size="lg">
              {saving ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" /> Salvando…
                </>
              ) : (
                "Registrar ocorrência"
              )}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

function Section({
  step,
  title,
  done,
  disabled,
  children,
}: {
  step: number;
  title: string;
  done?: boolean;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section
      className={cn(
        "rounded-xl border bg-card p-4 sm:p-5 shadow-sm transition-opacity",
        disabled && "opacity-60",
      )}
    >
      <div className="flex items-center gap-2 mb-3">
        <div
          className={cn(
            "h-6 w-6 rounded-full flex items-center justify-center text-xs font-semibold",
            done
              ? "bg-emerald-500 text-white"
              : "bg-muted text-muted-foreground border",
          )}
        >
          {done ? <Check className="h-3.5 w-3.5" /> : step}
        </div>
        <h2 className="text-sm font-semibold uppercase tracking-wide">{title}</h2>
      </div>
      <div className={cn(disabled && "pointer-events-none")}>{children}</div>
    </section>
  );
}

function QtyField({
  id,
  label,
  value,
  onChange,
  inputRef,
  onEnter,
  onBlur,
  accent,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  inputRef: React.RefObject<HTMLInputElement | null>;
  onEnter?: () => void;
  onBlur?: () => void;
  accent: "foreground" | "emerald" | "destructive";
}) {
  const accentCls =
    accent === "emerald"
      ? "text-emerald-600 dark:text-emerald-400"
      : accent === "destructive"
        ? "text-destructive"
        : "text-foreground";
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className={cn("text-xs uppercase tracking-wide", accentCls)}>
        {label}
      </Label>
      <Input
        id={id}
        ref={inputRef}
        inputMode="decimal"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
        onFocus={(e) => e.currentTarget.select()}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            onEnter?.();
          }
        }}
        placeholder="0"
        className={cn("h-14 text-2xl font-semibold text-center tabular-nums", accentCls)}
      />
    </div>
  );
}
