import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  ArrowLeft,
  RefreshCcw,
  Loader2,
  Upload,
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
  X,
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
  identificarColunas,
  criarFonteMapeada,
  LABEL_CAMPO,
  type ProdutoOrigemSync,
  type MapeamentoColunas,
  type CampoImportacao,
  type ResultadoSync,
  type IdentificadorPrincipal,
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
];

const CAMPOS_OBRIGATORIOS: CampoImportacao[] = ["descricao"];

function SincronizarPage() {
  const qc = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<Record<string, unknown>[]>([]);
  const [mapa, setMapa] = useState<MapeamentoColunas>({});
  const [principal, setPrincipal] = useState<IdentificadorPrincipal>("sku");
  const [parsing, setParsing] = useState(false);
  const [running, setRunning] = useState(false);
  const [resultado, setResultado] = useState<ResultadoSync | null>(null);

  const { data: syncs = [] } = useQuery<ProdutoOrigemSync[]>({
    queryKey: ["catalogo", "syncs"],
    queryFn: listarSyncs,
  });

  const handleFile = async (f: File) => {
    setParsing(true);
    setResultado(null);
    try {
      const { headers: hs, rows: rs } = await parseExcel(f);
      if (hs.length === 0) throw new Error("Planilha vazia ou ilegível");
      setFile(f);
      setHeaders(hs);
      setRows(rs);
      setMapa(identificarColunas(hs));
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
    setResultado(null);
    if (inputRef.current) inputRef.current.value = "";
  };

  const detectados = useMemo(
    () => CAMPOS_ORDEM.filter((c) => mapa[c]).length,
    [mapa],
  );
  const obrigatoriosOK = CAMPOS_OBRIGATORIOS.every((c) => mapa[c]);

  const executar = async () => {
    if (!obrigatoriosOK) {
      toast.error("Mapeie ao menos a coluna de Descrição");
      return;
    }
    setRunning(true);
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
      const res = await executarSync({ userId, fonte, identificadorPrincipal: principal });
      setResultado(res);
      toast.success(`${res.novos} novos, ${res.atualizados} atualizados`);
      qc.invalidateQueries({ queryKey: ["catalogo"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro na sincronização");
    } finally {
      setRunning(false);
    }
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
          Importe planilhas de qualquer layout — as colunas são reconhecidas automaticamente.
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
            <span className="text-xs text-muted-foreground">Cabeçalhos serão detectados automaticamente</span>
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
                {rows.length} linhas · {headers.length} colunas · {detectados} campos reconhecidos
              </div>
            </div>
            <Button variant="ghost" size="sm" onClick={reset}>
              <X className="h-4 w-4" />
            </Button>
          </div>
        )}
        {parsing && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground mt-3">
            <Loader2 className="h-4 w-4 animate-spin" /> Lendo planilha...
          </div>
        )}
      </div>

      {/* Mapeamento */}
      {file && headers.length > 0 && (
        <div className="rounded-xl border bg-card p-4 sm:p-5 shadow-sm">
          <h2 className="font-semibold mb-1">Mapeamento de colunas</h2>
          <p className="text-xs text-muted-foreground mb-4">
            Ajuste manualmente se algum campo foi identificado incorretamente.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {CAMPOS_ORDEM.map((campo) => {
              const detectado = mapa[campo];
              const obrigatorio = CAMPOS_OBRIGATORIOS.includes(campo);
              return (
                <div key={campo} className="space-y-1">
                  <label className="text-xs font-medium flex items-center gap-1.5">
                    {LABEL_CAMPO[campo]}
                    {obrigatorio && <span className="text-destructive">*</span>}
                    {detectado && (
                      <CheckCircle2 className="h-3 w-3 text-emerald-600" />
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
              Produtos existentes serão atualizados; novos serão criados.
            </p>
          </div>

          {/* Pré-visualização */}
          {rows.length > 0 && (
            <div className="mt-5">
              <div className="text-xs font-medium mb-2">Pré-visualização (primeiras 5 linhas)</div>
              <div className="border rounded-lg overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      {CAMPOS_ORDEM.filter((c) => mapa[c]).map((c) => (
                        <TableHead key={c} className="whitespace-nowrap">{LABEL_CAMPO[c]}</TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.slice(0, 5).map((r, i) => (
                      <TableRow key={i}>
                        {CAMPOS_ORDEM.filter((c) => mapa[c]).map((c) => (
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

      {/* Relatório */}
      {resultado && (
        <div className="rounded-xl border bg-card p-4 sm:p-5 shadow-sm">
          <h2 className="font-semibold mb-3 flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5 text-emerald-600" /> Relatório da importação
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-center">
            <Stat label="Processados" value={resultado.total} />
            <Stat label="Novos" value={resultado.novos} tone="emerald" />
            <Stat label="Atualizados" value={resultado.atualizados} tone="blue" />
            <Stat label="Ignorados" value={resultado.ignorados} tone="muted" />
            <Stat label="Com erro" value={resultado.erros.length} tone={resultado.erros.length ? "red" : "muted"} />
          </div>
          {resultado.erros.length > 0 && (
            <div className="mt-4">
              <div className="text-xs font-medium mb-2 flex items-center gap-1.5">
                <AlertCircle className="h-3.5 w-3.5 text-destructive" /> Erros por linha
              </div>
              <ul className="text-xs divide-y max-h-48 overflow-y-auto border rounded-lg">
                {resultado.erros.map((e) => (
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
