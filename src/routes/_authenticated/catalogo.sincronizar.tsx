import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { useSyncJob } from "@/contexts/sync-job-context";
import {
  ArrowLeft,
  RefreshCcw,
  Loader2,
  Upload,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
  X,
  Save,
  Trash2,
  Sparkles,
} from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  executarSync,
  listarSyncs,
  parseExcel,
  analisarColunas,
  criarFonteMapeada,
  LABEL_CAMPO,
  CAMPOS_OBRIGATORIOS,
  encontrarLayoutSalvo,
  listarLayoutsSalvos,
  salvarLayout,
  removerLayoutSalvo,
  type ProdutoOrigemSync,
  type MapeamentoColunas,
  type CampoImportacao,
  type ResultadoSync,
  type IdentificadorPrincipal,
  type ConfiancaCampo,
  type LayoutSalvo,
} from "@/services/catalogo.service";

export const Route = createFileRoute("/_authenticated/catalogo/sincronizar")({
  head: () => ({ meta: [{ title: "Sincronizar Catálogo" }] }),
  component: SincronizarPage,
});

const TIPO_LABEL: Record<ProdutoOrigemSync["tipo"], string> = {
  notas: "Base de notas",
  excel: "Excel",
  csv: "CSV",
  api: "API",
  erp: "ERP",
  manual: "Manual",
};

const CAMPOS_ORDEM: CampoImportacao[] = [
  "sku",
  "descricao",
  "ean",
  "dun",
  "nome_fornecedor_origem",
  "codigo_fornecedor_origem",
  "categoria",
  "unidade",
  "shelf_life",
];

const CONFIANCA_LIMITE = 0.7;

function SincronizarPage() {
  const navigate = useNavigate();
  const { iniciar, job } = useSyncJob();
  const running = job?.status === "rodando";
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [mapa, setMapa] = useState<MapeamentoColunas>({});
  const [analise, setAnalise] = useState<ConfiancaCampo[]>([]);
  const [principal, setPrincipal] = useState<IdentificadorPrincipal>("sku");
  const [layoutAplicado, setLayoutAplicado] = useState<LayoutSalvo | null>(null);
  const [parsing, setParsing] = useState(false);
  const [layoutsSalvos, setLayoutsSalvos] = useState<LayoutSalvo[]>([]);

  useEffect(() => { setLayoutsSalvos(listarLayoutsSalvos()); }, []);

  const { data: syncs = [] } = useQuery<ProdutoOrigemSync[]>({
    queryKey: ["catalogo", "syncs"],
    queryFn: listarSyncs,
  });

  const handleFile = async (f: File) => {
    setParsing(true);
    try {
      const { headers: hs, rows: rs } = await parseExcel(f);
      if (hs.length === 0) throw new Error("Planilha vazia ou ilegível");
      setFile(f);
      setHeaders(hs);
      setRows(rs);
      // Layout salvo tem prioridade máxima
      const salvo = encontrarLayoutSalvo(hs);
      if (salvo) {
        setMapa(salvo.mapa);
        setPrincipal(salvo.identificador);
        setLayoutAplicado(salvo);
        setAnalise(
          (Object.keys(salvo.mapa) as CampoImportacao[]).map((c) => ({
            campo: c, coluna: salvo.mapa[c] ?? null, confianca: 1, motivo: `Layout salvo: ${salvo.nome}`,
          })),
        );
        toast.success(`Layout "${salvo.nome}" aplicado automaticamente`);
      } else {
        const a = analisarColunas(hs, rs);
        setAnalise(a);
        setMapa(a.reduce<MapeamentoColunas>((acc, c) => { acc[c.campo] = c.coluna; return acc; }, {}));
        setLayoutAplicado(null);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Falha ao ler arquivo");
    } finally {
      setParsing(false);
    }
  };

  const reset = () => {
    setFile(null);
    setHeaders([]);
    setRows([]);
    setMapa({});
    setAnalise([]);
    setLayoutAplicado(null);
    if (inputRef.current) inputRef.current.value = "";
  };

  const infoPorCampo = useMemo(() => {
    const m = new Map<CampoImportacao, ConfiancaCampo>();
    analise.forEach((c) => m.set(c.campo, c));
    return m;
  }, [analise]);

  const camposMapeados = CAMPOS_ORDEM.filter((c) => mapa[c]);
  const obrigatoriosOK = CAMPOS_OBRIGATORIOS.every((c) => mapa[c]);
  const revisao = camposMapeados.filter((c) => {
    const info = infoPorCampo.get(c);
    return info && info.confianca < CONFIANCA_LIMITE;
  });

  const executar = async () => {
    if (!obrigatoriosOK) {
      toast.error("Mapeie ao menos a coluna de Descrição");
      return;
    }
    if (running) {
      toast.error("Já existe uma importação em andamento");
      return;
    }
    try {
      const { data: userData } = await supabase.auth.getUser();
      const userId = userData.user?.id;
      if (!userId) throw new Error("Sessão expirada");
      const fonte = criarFonteMapeada({
        tipo: "excel",
        descricao: `Excel — ${file?.name ?? "arquivo"} (${rows.length} linhas)`,
        rows,
        mapa,
      });
      iniciar({
        userId,
        fonte,
        identificadorPrincipal: principal,
        nomeArquivo: `${file?.name ?? "arquivo"} (${rows.length} linhas)`,
      });
      toast.success("Importação iniciada em segundo plano");
      navigate({ to: "/catalogo" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro ao iniciar importação");
    }
  };

  const salvarLayoutAtual = () => {
    const nome = window.prompt("Nome deste layout:", file?.name?.replace(/\.[^.]+$/, "") ?? "Meu layout");
    if (!nome?.trim()) return;
    salvarLayout({ nome: nome.trim(), headers, mapa, identificador: principal });
    setLayoutsSalvos(listarLayoutsSalvos());
    toast.success("Layout salvo");
  };

  const excluirLayout = (id: string) => {
    removerLayoutSalvo(id);
    setLayoutsSalvos(listarLayoutsSalvos());
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <Button asChild variant="ghost" size="sm" className="mb-2">
          <Link to="/catalogo">
            <ArrowLeft className="h-4 w-4 mr-1" /> Voltar
          </Link>
        </Button>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2">
          <RefreshCcw className="h-7 w-7 text-primary" /> Sincronizar catálogo
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Reconhecimento inteligente de colunas por cabeçalho, conteúdo e layouts conhecidos.
        </p>
      </div>

      {/* Upload */}
      <div className="rounded-xl border bg-card p-4 sm:p-5 shadow-sm">
        <h2 className="font-semibold mb-3 flex items-center gap-2">
          <FileSpreadsheet className="h-4 w-4" /> Arquivo Excel
        </h2>
        {!file ? (
          <label className="flex flex-col items-center justify-center gap-2 py-8 border-2 border-dashed rounded-lg cursor-pointer hover:bg-accent/40 transition">
            <Upload className="h-8 w-8 text-muted-foreground" />
            <span className="text-sm font-medium">Selecionar arquivo .xlsx</span>
            <span className="text-xs text-muted-foreground">Colunas e conteúdo serão analisados automaticamente</span>
            <Input
              ref={inputRef}
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleFile(f);
              }}
            />
          </label>
        ) : (
          <div className="flex items-center gap-3">
            <FileSpreadsheet className="h-5 w-5 text-primary" />
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium truncate">{file.name}</div>
              <div className="text-xs text-muted-foreground">
                {rows.length} linhas · {headers.length} colunas · {camposMapeados.length} campos mapeados
                {layoutAplicado && ` · Layout: ${layoutAplicado.nome}`}
              </div>
            </div>
            <Button variant="ghost" size="sm" onClick={reset}>
              <X className="h-4 w-4" />
            </Button>
          </div>
        )}
        {parsing && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground mt-3">
            <Loader2 className="h-4 w-4 animate-spin" /> Analisando planilha...
          </div>
        )}
      </div>

      {/* Mapeamento */}
      {file && headers.length > 0 && (
        <div className="rounded-xl border bg-card p-4 sm:p-5 shadow-sm">
          <div className="flex items-start justify-between gap-3 mb-3">
            <div>
              <h2 className="font-semibold">Mapeamento de colunas</h2>
              <p className="text-xs text-muted-foreground">
                Campos destacados em amarelo têm baixa confiança e precisam de revisão.
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={salvarLayoutAtual} disabled={!obrigatoriosOK}>
              <Save className="h-3.5 w-3.5 mr-1.5" /> Salvar layout
            </Button>
          </div>

          {revisao.length > 0 && (
            <div className="mb-3 rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/30 px-3 py-2 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span><strong>{revisao.length}</strong> campo(s) com baixa confiança — confira: {revisao.map((c) => LABEL_CAMPO[c]).join(", ")}.</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {CAMPOS_ORDEM.map((campo) => {
              const detectado = mapa[campo] ?? null;
              const info = infoPorCampo.get(campo);
              const obrigatorio = CAMPOS_OBRIGATORIOS.includes(campo);
              const baixa = detectado && info && info.confianca < CONFIANCA_LIMITE;
              const alta = detectado && info && info.confianca >= CONFIANCA_LIMITE;
              return (
                <div key={campo} className={`space-y-1 rounded-md p-2 -m-2 ${baixa ? "bg-amber-50 dark:bg-amber-950/20 ring-1 ring-amber-300" : ""}`}>
                  <label className="text-xs font-medium flex items-center gap-1.5">
                    {LABEL_CAMPO[campo]}
                    {obrigatorio && <span className="text-destructive">*</span>}
                    {alta && <CheckCircle2 className="h-3 w-3 text-emerald-600" />}
                    {baixa && <AlertCircle className="h-3 w-3 text-amber-600" />}
                    {info && detectado && (
                      <span className="ml-auto text-[10px] font-normal text-muted-foreground tabular-nums">
                        {Math.round(info.confianca * 100)}%
                      </span>
                    )}
                  </label>
                  <Select
                    value={detectado ?? "__none__"}
                    onValueChange={(v) =>
                      setMapa((m) => ({ ...m, [campo]: v === "__none__" ? null : v }))
                    }
                  >
                    <SelectTrigger className="h-9">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">— não mapear —</SelectItem>
                      {headers.map((h) => (
                        <SelectItem key={h} value={h}>{h}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {info?.motivo && detectado && (
                    <p className="text-[10px] text-muted-foreground">{info.motivo}</p>
                  )}
                </div>
              );
            })}
          </div>

          <div className="mt-5 pt-4 border-t space-y-1">
            <label className="text-xs font-medium">Identificador principal para atualização</label>
            <Select value={principal} onValueChange={(v) => setPrincipal(v as IdentificadorPrincipal)}>
              <SelectTrigger className="h-9 max-w-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="sku">SKU (recomendado)</SelectItem>
                <SelectItem value="ean">EAN</SelectItem>
                <SelectItem value="dun">DUN</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              Produtos existentes serão atualizados apenas quando houver mudança real.
            </p>
          </div>

          {/* Pré-visualização */}
          {rows.length > 0 && camposMapeados.length > 0 && (
            <div className="mt-5">
              <div className="text-xs font-medium mb-2">Pré-visualização (primeiras 5 linhas)</div>
              <div className="border rounded-lg overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      {camposMapeados.map((c) => (
                        <TableHead key={c} className="whitespace-nowrap">{LABEL_CAMPO[c]}</TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.slice(0, 5).map((r, i) => (
                      <TableRow key={i}>
                        {camposMapeados.map((c) => (
                          <TableCell key={c} className="text-xs whitespace-nowrap">
                            {String(r[mapa[c] as string] ?? "")}
                          </TableCell>
                        ))}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}

          <div className="mt-5 flex justify-end gap-2">
            <Button variant="outline" onClick={reset} disabled={running}>Cancelar</Button>
            <Button onClick={executar} disabled={running || !obrigatoriosOK}>
              {running ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" /> Importando...</> : "Importar produtos"}
            </Button>
          </div>
        </div>
      )}

      {/* Relatório da última importação (job em segundo plano) */}
      {job?.status === "concluido" && job.resultado && (
        <div className="rounded-xl border bg-card p-4 sm:p-5 shadow-sm">
          <h2 className="font-semibold mb-3 flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-emerald-600" /> Relatório da importação
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 text-center">
            <Stat label="Processados" value={job.resultado.total} />
            <Stat label="Novos" value={job.resultado.novos} tone="emerald" />
            <Stat label="Atualizados" value={job.resultado.atualizados} tone="blue" />
            <Stat label="Inalterados" value={job.resultado.inalterados} tone="muted" />
            <Stat label="Ignorados" value={job.resultado.ignorados} tone="muted" />
            <Stat label="Com erro" value={job.resultado.erros.length} tone={job.resultado.erros.length ? "red" : "muted"} />
          </div>
          {job.resultado.erros.length > 0 && (
            <div className="mt-4">
              <div className="text-xs font-medium mb-2 flex items-center gap-1.5">
                <AlertCircle className="h-3.5 w-3.5 text-destructive" /> Erros por linha
              </div>
              <ul className="text-xs divide-y max-h-48 overflow-y-auto border rounded-lg">
                {job.resultado.erros.map((e) => (
                  <li key={e.linha} className="px-3 py-1.5 flex gap-3">
                    <span className="font-mono text-muted-foreground shrink-0">L{e.linha}</span>
                    <span className="truncate">{e.motivo}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Layouts salvos */}
      {layoutsSalvos.length > 0 && (
        <div className="rounded-xl border bg-card p-4 sm:p-5 shadow-sm">
          <h2 className="font-semibold mb-3 flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-primary" /> Layouts salvos
          </h2>
          <ul className="divide-y">
            {layoutsSalvos.map((l) => (
              <li key={l.id} className="py-2 flex items-center gap-3">
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium">{l.nome}</div>
                  <div className="text-xs text-muted-foreground">
                    {Object.keys(l.mapa).filter((k) => l.mapa[k as CampoImportacao]).length} campos · id principal: {l.identificador.toUpperCase()}
                  </div>
                </div>
                <Button variant="ghost" size="sm" onClick={() => excluirLayout(l.id)}>
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Histórico */}
      <div className="rounded-xl border bg-card p-4 sm:p-5 shadow-sm">
        <h2 className="font-semibold mb-3">Histórico de sincronizações</h2>
        {syncs.length === 0 ? (
          <p className="text-sm text-muted-foreground py-3">Nenhuma sincronização executada ainda.</p>
        ) : (
          <ul className="divide-y">
            {syncs.map((s) => (
              <li key={s.id} className="py-2.5 flex items-center gap-3">
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium">{TIPO_LABEL[s.tipo]}</div>
                  <div className="text-xs text-muted-foreground truncate">{s.descricao}</div>
                </div>
                <div className="text-right text-xs">
                  <div className="tabular-nums">{s.total_novos} novos · {s.total_atualizados} atualizados</div>
                  <div className="text-muted-foreground">{new Date(s.executado_em).toLocaleString("pt-BR")}</div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value, tone = "default" }: { label: string; value: number; tone?: "default" | "emerald" | "blue" | "red" | "muted" }) {
  const toneCls = {
    default: "text-foreground",
    emerald: "text-emerald-600",
    blue: "text-blue-600",
    red: "text-destructive",
    muted: "text-muted-foreground",
  }[tone];
  return (
    <div className="rounded-lg border bg-background p-3">
      <div className={`text-2xl font-bold tabular-nums ${toneCls}`}>{value}</div>
      <div className="text-xs text-muted-foreground">{label}</div>
    </div>
  );
}
