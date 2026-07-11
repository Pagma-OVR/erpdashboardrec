import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, Loader2, PackageX, ScanLine, Upload, X, Check, Search } from "lucide-react";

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

  const { data: fornecedores = [] } = useQuery({
    queryKey: ["fornecedores"],
    queryFn: listarFornecedores,
    staleTime: 60_000,
  });

  useEffect(() => {
    scanRef.current?.focus();
  }, []);

  const executarBusca = async (raw?: string) => {
    const t = (raw ?? termo).trim();
    if (!t) return;
    setBuscando(true);
    try {
      const res = await buscarProdutos(t, 15);
      setResultados(res);
      if (res.length === 1) selecionarProduto(res[0]);
      else if (res.length === 0) {
        toast.info("Produto não encontrado no catálogo. Você pode cadastrar manualmente.");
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
    // Preenche fornecedor via conciliação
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
  };

  const limparProduto = () => {
    setProduto(null);
    setManual(false);
    setProdutoManualNome("");
    setProdutoManualCodigo("");
    setTermo("");
    scanRef.current?.focus();
  };

  const onFileSelect = (list: FileList | null) => {
    if (!list) return;
    const arr = Array.from(list).filter((f) => f.size <= 20 * 1024 * 1024);
    if (arr.length !== list.length) toast.warning("Ignorados arquivos maiores que 20 MB");
    setFiles((prev) => [...prev, ...arr]);
  };

  const parseNum = (v: string): number => {
    if (!v.trim()) return 0;
    const n = Number(v.replace(",", "."));
    return Number.isFinite(n) ? n : 0;
  };

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!produto && !manual) return toast.error("Selecione um produto do catálogo ou preencha manualmente");
    if (manual && !produtoManualNome.trim()) return toast.error("Informe o nome do produto");
    if (!fornecedor.trim()) return toast.error("Informe o fornecedor");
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
        quantidade_total: parseNum(qTotal),
        quantidade_aproveitavel: parseNum(qAp),
        quantidade_descarte: parseNum(qDesc),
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

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <Button asChild variant="ghost" size="sm" className="mb-2">
          <Link to="/avarias">
            <ArrowLeft className="h-4 w-4 mr-1" /> Voltar
          </Link>
        </Button>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2">
          <PackageX className="h-7 w-7 text-primary" /> Nova ocorrência
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Bipe o código de barras ou digite SKU, EAN, DUN ou parte da descrição.
        </p>
      </div>

      <form onSubmit={onSubmit} className="space-y-6 rounded-xl border bg-card p-5 sm:p-6 shadow-sm">
        {/* Bipagem */}
        <div className="rounded-lg border bg-muted/30 p-4 space-y-3">
          <Label className="text-xs uppercase text-muted-foreground flex items-center gap-1">
            <ScanLine className="h-3.5 w-3.5" /> Identificação do produto
          </Label>

          {!produto && !manual ? (
            <div className="flex gap-2">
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
              />
              <Button
                type="button"
                onClick={() => executarBusca()}
                disabled={buscando || !termo.trim()}
              >
                {buscando ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
              </Button>
            </div>
          ) : null}

          {resultados.length > 1 && (
            <ul className="border rounded max-h-56 overflow-auto divide-y bg-background">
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
            <div className="rounded border bg-background p-3 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-semibold flex items-center gap-1">
                  <Check className="h-4 w-4 text-emerald-600" />
                  {produto.descricao}
                </div>
                <div className="text-xs text-muted-foreground mt-0.5">
                  {produto.sku && <>SKU {produto.sku} · </>}
                  {produto.ean && <>EAN {produto.ean} · </>}
                  {produto.dun && <>DUN {produto.dun} · </>}
                  {produto.categoria ?? "Sem categoria"}
                </div>
              </div>
              <Button type="button" variant="ghost" size="sm" onClick={limparProduto}>
                Trocar
              </Button>
            </div>
          )}

          {manual && (
            <div className="rounded border bg-background p-3 space-y-2">
              <div className="text-xs text-muted-foreground">
                Cadastro manual (apenas para esta ocorrência — não altera o catálogo)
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
              <div className="flex gap-2">
                <Button type="button" variant="ghost" size="sm" onClick={limparProduto}>
                  Voltar para bipagem
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* Fornecedor */}
        <div className="space-y-2">
          <Label htmlFor="a-forn">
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

        {/* Quantidades */}
        <div className="rounded-lg border bg-muted/30 p-4 space-y-3">
          <div className="text-xs font-medium text-muted-foreground uppercase">Quantidades</div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-2">
              <Label htmlFor="a-qt-total">Total</Label>
              <Input id="a-qt-total" inputMode="decimal" value={qTotal} onChange={(e) => setQTotal(e.target.value)} placeholder="0" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="a-qt-ap">Aproveitável</Label>
              <Input id="a-qt-ap" inputMode="decimal" value={qAp} onChange={(e) => setQAp(e.target.value)} placeholder="0" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="a-qt-desc">Descarte</Label>
              <Input id="a-qt-desc" inputMode="decimal" value={qDesc} onChange={(e) => setQDesc(e.target.value)} placeholder="0" />
            </div>
          </div>
        </div>

        {/* Origem / destino */}
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label>Origem da avaria</Label>
            <Select value={origem} onValueChange={(v) => setOrigem(v as AvariaOrigem)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {ORIGEM_ORDER.map((o) => (
                  <SelectItem key={o} value={o}>{ORIGEM_LABEL[o]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Destino previsto</Label>
            <Select value={destino} onValueChange={(v) => setDestino(v as AvariaDestino)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {DESTINO_ORDER.map((d) => (
                  <SelectItem key={d} value={d}>{DESTINO_LABEL[d]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="a-motivo">Motivo</Label>
            <Input id="a-motivo" value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ex: Embalagem violada" maxLength={200} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="a-resp">Responsável</Label>
            <Input id="a-resp" value={responsavel} onChange={(e) => setResponsavel(e.target.value)} placeholder="Ex: João" maxLength={120} />
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="a-obs">Observações</Label>
          <Textarea id="a-obs" value={observacoes} onChange={(e) => setObservacoes(e.target.value)} rows={3} maxLength={2000} />
        </div>

        {/* Fotos */}
        <div className="space-y-2">
          <Label>Fotos (opcional)</Label>
          <label htmlFor="a-fotos" className="flex items-center justify-center gap-2 h-24 rounded-lg border border-dashed cursor-pointer hover:bg-muted/40 text-sm text-muted-foreground">
            <Upload className="h-4 w-4" /> Clique para adicionar fotos
          </label>
          <input id="a-fotos" type="file" accept="image/*" multiple className="hidden" onChange={(e) => onFileSelect(e.target.files)} />
          {files.length > 0 && (
            <ul className="grid gap-2 grid-cols-2 sm:grid-cols-3 mt-2">
              {files.map((f, i) => (
                <li key={i} className="flex items-center gap-2 rounded border p-2 text-xs bg-background">
                  <span className="truncate flex-1" title={f.name}>{f.name}</span>
                  <button type="button" onClick={() => setFiles(files.filter((_, ix) => ix !== i))} className="p-1 hover:text-destructive" aria-label="Remover">
                    <X className="h-3.5 w-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button asChild type="button" variant="ghost">
            <Link to="/avarias">Cancelar</Link>
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? (<><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Salvando…</>) : "Registrar ocorrência"}
          </Button>
        </div>
      </form>
    </div>
  );
}
