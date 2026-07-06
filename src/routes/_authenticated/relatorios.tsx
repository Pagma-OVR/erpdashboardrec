import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FileDown, FileSpreadsheet, BarChart3 } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatMoney, STATUS_OPTIONS, statusInfo, type Nota, type NotaStatus } from "@/lib/notas";
import { exportToExcel, exportToPDF } from "@/lib/exports";

export const Route = createFileRoute("/_authenticated/relatorios")({
  head: () => ({ meta: [{ title: "Relatórios — NotaFiscal ERP" }] }),
  component: Relatorios,
});

function Relatorios() {
  const [de, setDe] = useState("");
  const [ate, setAte] = useState("");
  const [status, setStatus] = useState<NotaStatus | "all">("all");
  const [fornecedor, setFornecedor] = useState("");

  const { data = [] } = useQuery({
    queryKey: ["notas", "all"],
    queryFn: async () => {
      const { data } = await supabase.from("notas_fiscais").select("*");
      return (data ?? []) as Nota[];
    },
  });

  const filtrado = useMemo(() => {
    return data.filter((n) => {
      if (de && n.data_emissao < de) return false;
      if (ate && n.data_emissao > ate) return false;
      if (status !== "all" && n.status !== status) return false;
      if (fornecedor && !n.fornecedor.toLowerCase().includes(fornecedor.toLowerCase())) return false;
      return true;
    });
  }, [data, de, ate, status, fornecedor]);

  const total = filtrado.length;
  const valor = filtrado.reduce((s, n) => s + Number(n.valor_nota ?? 0), 0);
  const finalizadas = filtrado.filter((n) => n.status === "finalizada").length;
  const porStatus = STATUS_OPTIONS.map((s) => ({
    label: s.label,
    qtd: filtrado.filter((n) => n.status === s.value).length,
    valor: filtrado.filter((n) => n.status === s.value).reduce((sum, n) => sum + Number(n.valor_nota ?? 0), 0),
  }));

  return (
    <div className="space-y-5">
      <header className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Relatórios</h1>
          <p className="text-sm text-muted-foreground mt-1">Consolide indicadores por período, status e fornecedor.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => exportToExcel(filtrado, "relatorio")} disabled={!filtrado.length}>
            <FileSpreadsheet className="h-4 w-4 mr-1.5" />Excel
          </Button>
          <Button variant="outline" size="sm" onClick={() => exportToPDF(filtrado, "relatorio")} disabled={!filtrado.length}>
            <FileDown className="h-4 w-4 mr-1.5" />PDF
          </Button>
        </div>
      </header>

      <div className="rounded-xl border bg-card p-5 shadow-sm">
        <h3 className="font-semibold text-sm mb-3">Filtros</h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1"><Label className="text-xs">De</Label><Input type="date" value={de} onChange={(e) => setDe(e.target.value)} /></div>
          <div className="space-y-1"><Label className="text-xs">Até</Label><Input type="date" value={ate} onChange={(e) => setAte(e.target.value)} /></div>
          <div className="space-y-1"><Label className="text-xs">Status</Label>
            <Select value={status} onValueChange={(v) => setStatus(v as NotaStatus | "all")}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                {STATUS_OPTIONS.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1"><Label className="text-xs">Fornecedor</Label><Input value={fornecedor} onChange={(e) => setFornecedor(e.target.value)} /></div>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Kpi label="Notas no período" value={total} />
        <Kpi label="Valor total" value={formatMoney(valor)} />
        <Kpi label="Finalizadas" value={`${finalizadas} (${total ? Math.round((finalizadas/total)*100) : 0}%)`} />
      </div>

      <div className="rounded-xl border bg-card shadow-sm overflow-hidden">
        <div className="px-5 py-3 border-b flex items-center gap-2">
          <BarChart3 className="h-4 w-4 text-primary" />
          <h3 className="font-semibold text-sm">Consolidado por Status</h3>
        </div>
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
            <tr>
              <th className="text-left px-5 py-2 font-semibold">Status</th>
              <th className="text-right px-3 py-2 font-semibold">Quantidade</th>
              <th className="text-right px-5 py-2 font-semibold">Valor</th>
            </tr>
          </thead>
          <tbody>
            {porStatus.map((s) => (
              <tr key={s.label} className="border-t">
                <td className="px-5 py-2.5">{s.label}</td>
                <td className="px-3 py-2.5 text-right tabular-nums">{s.qtd}</td>
                <td className="px-5 py-2.5 text-right tabular-nums font-medium">{formatMoney(s.valor)}</td>
              </tr>
            ))}
            <tr className="border-t bg-muted/30 font-semibold">
              <td className="px-5 py-2.5">Total</td>
              <td className="px-3 py-2.5 text-right tabular-nums">{total}</td>
              <td className="px-5 py-2.5 text-right tabular-nums">{formatMoney(valor)}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="rounded-xl border bg-card shadow-sm overflow-hidden">
        <div className="px-5 py-3 border-b"><h3 className="font-semibold text-sm">Detalhamento</h3></div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
              <tr>
                <th className="text-left px-4 py-2 font-semibold">Fornecedor</th>
                <th className="text-left px-3 py-2 font-semibold">NF</th>
                <th className="text-left px-3 py-2 font-semibold">Motivo</th>
                <th className="text-right px-3 py-2 font-semibold">Valor</th>
                <th className="text-left px-4 py-2 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody>
              {filtrado.length === 0 ? <tr><td colSpan={5} className="px-4 py-10 text-center text-muted-foreground">Sem registros.</td></tr>
              : filtrado.map((n) => (
                <tr key={n.id} className="border-t">
                  <td className="px-4 py-2 truncate max-w-[220px]">{n.fornecedor}</td>
                  <td className="px-3 py-2 text-muted-foreground">{n.numero_nota ?? "—"}</td>
                  <td className="px-3 py-2 text-muted-foreground truncate max-w-[240px]">{n.motivo_devolucao}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{formatMoney(n.valor_nota)}</td>
                  <td className="px-4 py-2">{statusInfo(n.status).label}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function Kpi({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-xl border bg-card p-5 shadow-sm">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-2xl font-bold mt-1 tabular-nums">{value}</div>
    </div>
  );
}
