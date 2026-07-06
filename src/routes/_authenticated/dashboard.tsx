import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  FileText, Building2, RotateCcw, TrendingUp, Plus, ArrowRight,
  Clock, DollarSign,
} from "lucide-react";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid,
  PieChart, Pie, Cell, Legend, AreaChart, Area,
} from "recharts";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { StatusBadge, PrioridadeBadge } from "@/components/badges";
import {
  formatDate, formatMoney, statusInfo, STATUS_OPTIONS,
  diasEntre, type Nota,
} from "@/lib/notas";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — NotaFiscal ERP" },
      { name: "description", content: "Indicadores operacionais das devoluções de notas fiscais." },
    ],
  }),
  component: Dashboard,
});

const CHART_COLORS = ["#3b82f6", "#8b5cf6", "#f59e0b", "#10b981", "#ef4444", "#6366f1", "#64748b"];

function Dashboard() {
  const { data: notas = [], isLoading } = useQuery({
    queryKey: ["notas", "all"],
    queryFn: async () => {
      const { data, error } = await supabase.from("notas_fiscais").select("*").order("data_cadastro", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Nota[];
    },
  });

  const { data: fornecedoresAtivos = 0 } = useQuery({
    queryKey: ["fornecedores-count"],
    queryFn: async () => {
      const { count } = await supabase.from("fornecedores").select("*", { count: "exact", head: true }).eq("ativo", true);
      return count ?? 0;
    },
  });

  const totalNotas = notas.length;
  const emAnalise = notas.filter((n) => ["em_analise", "em_conferencia", "enviada_fornecedor", "aguardando_retorno"].includes(n.status)).length;
  const finalizadas = notas.filter((n) => n.status === "finalizada").length;
  const valorTotal = notas.reduce((s, n) => s + Number(n.valor_nota ?? 0), 0);

  const prazos = notas
    .filter((n) => n.status === "finalizada" && n.finalizada_em)
    .map((n) => diasEntre(n.data_cadastro, n.finalizada_em))
    .filter((x): x is number => x !== null);
  const prazoMedio = prazos.length ? Math.round(prazos.reduce((a, b) => a + b, 0) / prazos.length) : 0;

  const fornecedoresUnicos = new Set(notas.map((n) => n.fornecedor.trim().toLowerCase())).size;

  // Evolução mensal (12 meses)
  const now = new Date();
  const meses: { key: string; label: string; total: number; valor: number }[] = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    meses.push({ key, label: d.toLocaleDateString("pt-BR", { month: "short" }).replace(".", ""), total: 0, valor: 0 });
  }
  notas.forEach((n) => {
    const d = new Date(n.data_emissao + "T00:00:00");
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const m = meses.find((x) => x.key === key);
    if (m) { m.total++; m.valor += Number(n.valor_nota ?? 0); }
  });

  // Distribuição por status
  const porStatus = STATUS_OPTIONS.map((s) => ({
    name: s.label,
    value: notas.filter((n) => n.status === s.value).length,
  })).filter((x) => x.value > 0);

  // Top motivos
  const porMotivo = Object.entries(
    notas.reduce<Record<string, number>>((acc, n) => {
      acc[n.motivo_devolucao] = (acc[n.motivo_devolucao] ?? 0) + 1;
      return acc;
    }, {}),
  )
    .map(([motivo, total]) => ({ motivo, total }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 6);

  // Ranking fornecedores
  const rankFornecedor = Object.entries(
    notas.reduce<Record<string, { qtd: number; valor: number }>>((acc, n) => {
      const k = n.fornecedor;
      acc[k] ??= { qtd: 0, valor: 0 };
      acc[k].qtd++;
      acc[k].valor += Number(n.valor_nota ?? 0);
      return acc;
    }, {}),
  )
    .map(([fornecedor, v]) => ({ fornecedor, qtd: v.qtd, valor: v.valor }))
    .sort((a, b) => b.valor - a.valor)
    .slice(0, 8);

  const ultimas = notas.slice(0, 6);

  return (
    <div className="space-y-6">
      <header className="flex items-start justify-between gap-4 flex-wrap">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Dashboard Operacional</h1>
          <p className="text-sm text-muted-foreground mt-1">Visão consolidada das devoluções em andamento e finalizadas.</p>
        </div>
        <Button asChild size="lg" className="shrink-0">
          <Link to="/notas/nova"><Plus className="h-4 w-4 mr-1.5" /> Nova nota</Link>
        </Button>
      </header>

      <div className="grid gap-4 grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <KPI label="Total de Notas" value={totalNotas} icon={FileText} tone="blue" loading={isLoading} />
        <KPI label="Em Análise" value={emAnalise} icon={RotateCcw} tone="amber" loading={isLoading} />
        <KPI label="Finalizadas" value={finalizadas} icon={TrendingUp} tone="emerald" loading={isLoading} />
        <KPI label="Valor Devolvido" value={formatMoney(valorTotal)} icon={DollarSign} tone="indigo" loading={isLoading} />
        <KPI label="Prazo Médio" value={`${prazoMedio} d`} icon={Clock} tone="purple" loading={isLoading} />
        <KPI label="Fornecedores Ativos" value={fornecedoresAtivos || fornecedoresUnicos} icon={Building2} tone="slate" loading={isLoading} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Evolução Mensal" subtitle="Últimos 12 meses" className="lg:col-span-2">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={meses}>
                <defs>
                  <linearGradient id="grad1" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#3b82f6" stopOpacity={0.4} />
                    <stop offset="100%" stopColor="#3b82f6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                <Area type="monotone" dataKey="total" stroke="#3b82f6" strokeWidth={2} fill="url(#grad1)" name="Notas" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card title="Distribuição por Status">
          <div className="h-64">
            {porStatus.length === 0 ? <Empty /> : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={porStatus} dataKey="value" nameKey="name" outerRadius={80} innerRadius={45}>
                    {porStatus.map((_, i) => <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />)}
                  </Pie>
                  <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Principais Motivos" subtitle="Top 6">
          <div className="h-64">
            {porMotivo.length === 0 ? <Empty /> : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={porMotivo} layout="vertical" margin={{ left: 10 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" horizontal={false} />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis type="category" dataKey="motivo" width={140} tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                  <Bar dataKey="total" fill="#8b5cf6" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>

        <Card title="Valor Devolvido por Mês" subtitle="Últimos 12 meses">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={meses}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={(v) => `R$${(v/1000).toFixed(0)}k`} />
                <Tooltip formatter={(v: number) => formatMoney(v)} contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                <Bar dataKey="valor" fill="#10b981" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <Card title="Ranking de Fornecedores" subtitle="Por valor devolvido (Top 8)">
        <div className="h-72">
          {rankFornecedor.length === 0 ? <Empty /> : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={rankFornecedor} layout="vertical" margin={{ left: 10 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" horizontal={false} />
                <XAxis type="number" tick={{ fontSize: 11 }} tickFormatter={(v) => `R$${(v/1000).toFixed(0)}k`} axisLine={false} tickLine={false} />
                <YAxis type="category" dataKey="fornecedor" width={160} tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip formatter={(v: number) => formatMoney(v)} contentStyle={{ borderRadius: 8, fontSize: 12 }} />
                <Bar dataKey="valor" fill="#3b82f6" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </Card>

      <Card
        title="Últimas Notas"
        subtitle="6 mais recentes"
        action={<Button asChild variant="ghost" size="sm"><Link to="/notas">Ver todas <ArrowRight className="h-3.5 w-3.5 ml-1" /></Link></Button>}
      >
        {ultimas.length === 0 ? (
          <div className="py-12 text-center text-sm text-muted-foreground">
            Nenhuma nota cadastrada. <Link to="/notas/nova" className="text-primary font-medium hover:underline">Cadastrar a primeira</Link>
          </div>
        ) : (
          <div className="overflow-x-auto -mx-5">
            <table className="w-full text-sm">
              <thead className="text-xs uppercase text-muted-foreground border-y bg-muted/30">
                <tr>
                  <th className="text-left px-5 py-2 font-semibold">Fornecedor</th>
                  <th className="text-left px-3 py-2 font-semibold">NF</th>
                  <th className="text-left px-3 py-2 font-semibold">Emissão</th>
                  <th className="text-right px-3 py-2 font-semibold">Valor</th>
                  <th className="text-left px-3 py-2 font-semibold">Status</th>
                  <th className="text-left px-5 py-2 font-semibold">Prioridade</th>
                </tr>
              </thead>
              <tbody>
                {ultimas.map((n) => (
                  <tr key={n.id} className="border-b last:border-0 hover:bg-accent/30">
                    <td className="px-5 py-2.5 font-medium truncate max-w-[220px]">
                      <Link to="/notas/$id" params={{ id: n.id }} className="hover:text-primary">{n.fornecedor}</Link>
                    </td>
                    <td className="px-3 py-2.5 text-muted-foreground">{n.numero_nota ?? "—"}</td>
                    <td className="px-3 py-2.5 text-muted-foreground whitespace-nowrap">{formatDate(n.data_emissao)}</td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap tabular-nums">{formatMoney(n.valor_nota)}</td>
                    <td className="px-3 py-2.5"><StatusBadge status={n.status} /></td>
                    <td className="px-5 py-2.5"><PrioridadeBadge prioridade={n.prioridade} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

function KPI({ label, value, icon: Icon, tone, loading }: {
  label: string; value: number | string;
  icon: React.ComponentType<{ className?: string }>;
  tone: "blue" | "amber" | "emerald" | "indigo" | "purple" | "slate";
  loading?: boolean;
}) {
  const tones: Record<string, string> = {
    blue: "bg-blue-100 text-blue-700",
    amber: "bg-amber-100 text-amber-700",
    emerald: "bg-emerald-100 text-emerald-700",
    indigo: "bg-indigo-100 text-indigo-700",
    purple: "bg-purple-100 text-purple-700",
    slate: "bg-slate-100 text-slate-700",
  };
  return (
    <div className="rounded-xl border bg-card p-4 shadow-sm hover:shadow-md transition-shadow">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs text-muted-foreground truncate">{label}</div>
          <div className="text-xl sm:text-2xl font-bold mt-1 tabular-nums">{loading ? "—" : value}</div>
        </div>
        <div className={`grid h-9 w-9 place-items-center rounded-lg shrink-0 ${tones[tone]}`}>
          <Icon className="h-4 w-4" />
        </div>
      </div>
    </div>
  );
}

function Card({ title, subtitle, children, action, className }: {
  title: string; subtitle?: string; children: React.ReactNode; action?: React.ReactNode; className?: string;
}) {
  return (
    <div className={`rounded-xl border bg-card p-5 shadow-sm ${className ?? ""}`}>
      <div className="flex items-start justify-between gap-3 mb-4">
        <div className="min-w-0">
          <h3 className="font-semibold truncate">{title}</h3>
          {subtitle && <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </div>
  );
}

function Empty() { return <div className="h-full grid place-items-center text-sm text-muted-foreground">Sem dados ainda.</div>; }
