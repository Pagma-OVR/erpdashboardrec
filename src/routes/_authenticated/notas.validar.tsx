import { pageHead } from "@/lib/page-head";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, ClipboardPaste, FileSpreadsheet, CheckCircle2, AlertTriangle, ListChecks } from "lucide-react";


import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import {
  converterParaImportadas,
  lerPlanilhaInteligente,
  mapearColunas,
  parseColagem,
  validarECriarPendencias,
  type NotaImportada,
  type RelatorioValidacao,
} from "@/services/pendencias.service";

export const Route = createFileRoute("/_authenticated/notas/validar")({
  head: () => pageHead("Validar Consinco", "Compare as notas do Consinco TOTVS com os registros do MamboDock e identifique pendências."),
  component: ValidarNotas,
});

type Campo = "numero_nota" | "serie" | "fornecedor" | "cnpj_fornecedor" | "valor_nota" | "data_emissao" | "status_origem";
const CAMPO_LABEL: Record<Campo, string> = {
  numero_nota: "Número da nota *",
  serie: "Série",
  fornecedor: "Fornecedor *",
  cnpj_fornecedor: "CNPJ do fornecedor",
  valor_nota: "Valor da nota",
  data_emissao: "Data de emissão",
  status_origem: "Status (Consinco)",
};

function ValidarNotas() {
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const [texto, setTexto] = useState("");
  const [linhas, setLinhas] = useState<Record<string, unknown>[]>([]);
  const [cabecalhos, setCabecalhos] = useState<string[]>([]);
  const [mapa, setMapa] = useState<Partial<Record<Campo, string>>>({});
  const [processando, setProcessando] = useState(false);
  const [relatorio, setRelatorio] = useState<RelatorioValidacao | null>(null);

  const notasPrevias = useMemo<NotaImportada[]>(
    () => converterParaImportadas(linhas, mapa),
    [linhas, mapa],
  );

  const analisarTexto = () => {
    if (!texto.trim()) {
      toast.error("Cole os dados primeiro.");
      return;
    }
    const { linhas: l, mapa: m } = parseColagem(texto);
    if (l.length === 0) {
      toast.error("Não foi possível identificar linhas.");
      return;
    }
    setCabecalhos(Object.keys(l[0]));
    setLinhas(l);
    setMapa(m);
    setRelatorio(null);
    toast.success(`${l.length} linhas detectadas.`);
  };

  const carregarPlanilha = async (file: File) => {
    try {
      const { cabecalhos: heads, linhas: rows, linhaCabecalho, abaUsada } = await lerPlanilhaInteligente(file);
      if (rows.length === 0) {
        toast.error("Planilha sem linhas de dados após o cabeçalho.");
        return;
      }
      setCabecalhos(heads);
      setLinhas(rows);
      setMapa(mapearColunas(heads));
      setRelatorio(null);
      toast.success(
        `${rows.length} linhas carregadas — aba "${abaUsada}", cabeçalho na linha ${linhaCabecalho + 1}.`,
      );
    } catch (e) {
      console.error("Falha ao ler planilha:", e);
      toast.error(
        e instanceof Error
          ? `Erro ao ler planilha: ${e.message}`
          : "Erro ao ler planilha. Verifique se é um .xlsx válido.",
      );
    }
  };

  const validar = async () => {
    if (notasPrevias.length === 0) {
      toast.error("Mapeie ao menos Número da nota e Fornecedor.");
      return;
    }
    setProcessando(true);
    try {
      const { data: user } = await supabase.auth.getUser();
      if (!user.user) throw new Error("Sessão expirada.");
      const rel = await validarECriarPendencias(notasPrevias, user.user.id);
      setRelatorio(rel);
      toast.success(
        `${rel.encontradas}/${rel.total} já cadastradas. ${rel.pendenciasCriadas} pendências criadas.`,
      );
    } catch (e) {
      console.error("Falha ao validar notas:", e);
      toast.error(e instanceof Error ? e.message : "Erro ao validar. Verifique o console para detalhes.");
    } finally {
      setProcessando(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div>
        <Button asChild variant="ghost" size="sm" className="mb-2">
          <Link to="/notas"><ArrowLeft className="h-4 w-4 mr-1.5" />Voltar</Link>
        </Button>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Validar notas CONSINCO / TOTVS</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Cole a lista ou envie a planilha exportada. O sistema identifica quais notas ainda não estão cadastradas
          e cria pendências automaticamente (sem duplicar).
        </p>
      </div>

      <section className="rounded-xl border bg-card p-4 sm:p-5 shadow-sm space-y-4">
        <div className="flex items-center gap-2 text-sm font-semibold">
          <ClipboardPaste className="h-4 w-4" /> 1. Importe os dados
        </div>
        <div className="grid gap-4 lg:grid-cols-[1fr_auto_auto]">
          <Textarea
            rows={6}
            placeholder="Cole aqui (CSV, TSV ou colunas separadas por tabulação). A primeira linha deve conter os cabeçalhos: Número, Fornecedor, CNPJ, Valor, Emissão…"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
          />
          <Button type="button" onClick={analisarTexto} variant="outline">Analisar colagem</Button>
          <div className="flex flex-col gap-2">
            <input
              ref={inputRef}
              type="file"
              accept=".xlsx,.xls,.xlsm,.xlsb,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void carregarPlanilha(f);
                e.target.value = "";
              }}
            />
            <Button type="button" onClick={() => inputRef.current?.click()}>
              <FileSpreadsheet className="h-4 w-4 mr-1.5" /> Carregar .xlsx
            </Button>
          </div>
        </div>
      </section>

      {cabecalhos.length > 0 && (
        <section className="rounded-xl border bg-card p-4 sm:p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <ListChecks className="h-4 w-4" /> 2. Confira o mapeamento das colunas
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {(Object.keys(CAMPO_LABEL) as Campo[]).map((c) => (
              <div key={c}>
                <Label className="text-xs">{CAMPO_LABEL[c]}</Label>
                <Select
                  value={mapa[c] ?? "__none__"}
                  onValueChange={(v) => setMapa((m) => ({ ...m, [c]: v === "__none__" ? undefined : v }))}
                >
                  <SelectTrigger><SelectValue placeholder="Não mapeado" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">— Não mapeado —</SelectItem>
                    {cabecalhos.map((h) => (
                      <SelectItem key={h} value={h}>{h}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">
            {notasPrevias.length} linhas válidas prontas para validação
            {linhas.length - notasPrevias.length > 0
              ? ` · ${linhas.length - notasPrevias.length} linhas ignoradas (faltando número ou fornecedor)`
              : ""}
            .
          </p>
          <div className="flex justify-end">
            <Button onClick={validar} disabled={processando || notasPrevias.length === 0}>
              {processando ? "Validando…" : `Validar ${notasPrevias.length} notas`}
            </Button>
          </div>
        </section>
      )}

      {relatorio && (
        <section className="rounded-xl border bg-card p-4 sm:p-5 shadow-sm space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <CheckCircle2 className="h-4 w-4" /> 3. Relatório
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <Kpi label="Analisadas" value={relatorio.total} />
            <Kpi label="Já cadastradas" value={relatorio.encontradas} tone="ok" />
            <Kpi label="Não cadastradas" value={relatorio.naoCadastradas.length} tone="warn" />
            <Kpi label="Canceladas (ignoradas)" value={relatorio.canceladasIgnoradas} tone="muted" />
            <Kpi label="Pendências criadas" value={relatorio.pendenciasCriadas} tone="info" />
          </div>
          {relatorio.pendenciasExistentes > 0 && (
            <p className="text-xs text-muted-foreground">
              {relatorio.pendenciasExistentes} pendência(s) já existiam e foram mantidas.
            </p>
          )}
          {relatorio.canceladasIgnoradas > 0 && (
            <p className="text-xs text-muted-foreground">
              {relatorio.canceladasIgnoradas} nota(s) canceladas/denegadas na origem foram ignoradas automaticamente.
            </p>
          )}
          {relatorio.naoCadastradas.length > 0 && (
            <div className="rounded-lg border overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
                  <tr>
                    <th className="text-left px-3 py-2">Número</th>
                    <th className="text-left px-3 py-2">Fornecedor</th>
                    <th className="text-left px-3 py-2">CNPJ</th>
                    <th className="text-left px-3 py-2">Emissão</th>
                    <th className="text-right px-3 py-2">Valor</th>
                  </tr>
                </thead>
                <tbody>
                  {relatorio.naoCadastradas.slice(0, 50).map((n, i) => (
                    <tr key={`${n.numero_nota}-${i}`} className="border-t">
                      <td className="px-3 py-2 font-medium">{n.numero_nota}</td>
                      <td className="px-3 py-2">{n.fornecedor}</td>
                      <td className="px-3 py-2 text-muted-foreground">{n.cnpj_fornecedor ?? "—"}</td>
                      <td className="px-3 py-2 text-muted-foreground">{n.data_emissao ?? "—"}</td>
                      <td className="px-3 py-2 text-right">
                        {n.valor_nota != null ? n.valor_nota.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {relatorio.naoCadastradas.length > 50 && (
                <div className="px-3 py-2 text-xs text-muted-foreground border-t">
                  Exibindo 50 de {relatorio.naoCadastradas.length}. Veja todas em Pendências.
                </div>
              )}
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => { setRelatorio(null); setLinhas([]); setCabecalhos([]); setTexto(""); }}>
              Nova validação
            </Button>
            <Button onClick={() => navigate({ to: "/notas/pendencias" })}>
              Ver pendências
            </Button>
          </div>
        </section>
      )}
    </div>
  );
}

function Kpi({ label, value, tone }: { label: string; value: number; tone?: "ok" | "warn" | "info" | "muted" }) {
  const cls =
    tone === "ok"
      ? "bg-success/10 text-success border-success/30"
      : tone === "warn"
        ? "bg-warning/10 text-warning border-warning/30"
        : tone === "info"
          ? "bg-info/10 text-info border-info/30"
          : "bg-muted";
  return (
    <div className={`rounded-lg border p-3 ${cls}`}>
      <div className="text-xs opacity-80">{label}</div>
      <div className="text-2xl font-bold tabular-nums">{value}</div>
    </div>
  );
}
