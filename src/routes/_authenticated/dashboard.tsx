import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import {
  FileText,
  Building2,
  RotateCcw,
  TrendingUp,
  Plus,
  ArrowRight,
  Receipt,
  DollarSign,
  Calendar,
  AlertTriangle,
  CheckCircle2,
  Clock,
} from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  type TooltipProps,
} from "recharts";

function abreviarFornecedor(nome: string, max = 18): string {
  const limpo = nome.trim();
  if (limpo.length <= max) return limpo;
  const palavras = limpo.split(/\s+/);
  if (palavras.length > 1) {
    const primeiras = palavras.slice(0, 2).join(" ");
    if (primeiras.length <= max) return primeiras + "…";
  }
  return limpo.slice(0, max - 1) + "…";
}

function diasDesde(dataISO: string): number {
  const t = new Date(dataISO.length <= 10 ? dataISO + "T00:00:00" : dataISO).getTime();
  return Math.max(0, Math.floor((Date.now() - t) / (24 * 60 * 60 * 1000)));
}

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { formatDate, formatDateTime, type Nota } from "@/lib/notas";

type CanhotoLite = {
  id: string;
  fornecedor: string;
  status: string;
  devolucao_pendente: boolean;
  pagamento_pendente: boolean;
  data_retencao: string;
  valor: number | null;
};

type PagamentoLite = {
  id: string;
  fornecedor_id: string | null;
  valor: number;
  status: string;
  vencimento: string | null;
};

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — NotaFiscal" },
      { name: "description", content: "Visão geral das suas notas fiscais de devolução." },
    ],
  }),
  component: Dashboard,
});

function Dashboard() {
  const { data, isLoading } = useQuery({
    queryKey: ["notas", "all"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("notas_fiscais")
        .select("*")
        .order("data_cadastro", { ascending: false });
      if (error) throw error;
      return (data ?? []) as Nota[];
    },
  });

  const { data: canhotos = [] } = useQuery<CanhotoLite[]>({
    queryKey: ["canhotos", "dashboard"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("canhotos_retidos")
        .select("id, fornecedor, status, devolucao_pendente, pagamento_pendente, data_retencao, valor");
      if (error) return [];
      return (data ?? []) as CanhotoLite[];
    },
  });

  const { data: pagamentos = [] } = useQuery<PagamentoLite[]>({
    queryKey: ["pagamentos", "dashboard"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("pagamentos")
        .select("id, fornecedor_id, valor, status, vencimento");
      if (error) return [];
      return (data ?? []) as PagamentoLite[];
    },
  });

  const notas = data ?? [];
  const totalNotas = notas.length;
  const fornecedoresSet = new Set(notas.map((n) => n.fornecedor.trim().toLowerCase()));
  const totalFornecedores = fornecedoresSet.size;

  // Devoluções por mês (últimos 6 meses)
  const now = new Date();
  const meses: { key: string; label: string; total: number }[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    meses.push({
      key,
      label: d.toLocaleDateString("pt-BR", { month: "short" }).replace(".", ""),
      total: 0,
    });
  }
  notas.forEach((n) => {
    const d = new Date(n.data_emissao + "T00:00:00");
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const m = meses.find((x) => x.key === key);
    if (m) m.total++;
  });
  const totalMesAtual = meses[meses.length - 1]?.total ?? 0;

  // Por fornecedor (top 6)
  const porFornecedor = Object.entries(
    notas.reduce<Record<string, number>>((acc, n) => {
      acc[n.fornecedor] = (acc[n.fornecedor] ?? 0) + 1;
      return acc;
    }, {}),
  )
    .map(([fornecedor, total]) => ({ fornecedor, total }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 6);

  const ultimas = notas.slice(0, 5);

  // Indicadores operacionais
  const hojeStr = new Date().toISOString().slice(0, 10);
  const mesStr = hojeStr.slice(0, 7);
  const notasHoje = notas.filter((n) => (n.data_cadastro ?? "").slice(0, 10) === hojeStr).length;
  const notasMes = notas.filter((n) => (n.data_cadastro ?? "").slice(0, 7) === mesStr).length;
  const finalizadasMes = notas.filter(
    (n) => n.status === "finalizada" && (n.finalizada_em ?? "").slice(0, 7) === mesStr,
  ).length;
  const canhotosPendentes = canhotos.filter((c) => c.status === "pendente");
  const pagamentosPendentes = pagamentos.filter((p) => p.status === "pendente");
  const devolucoesEmAndamento = notas.filter((n) => n.status && n.status !== "finalizada");
  const processosPendentes =
    canhotosPendentes.length + pagamentosPendentes.length + devolucoesEmAndamento.length;
  const fornecedorTop = porFornecedor[0];

  // "O que precisa da minha atenção hoje"
  type Atencao = {
    id: string;
    titulo: string;
    subtitulo: string;
    dias: number;
    prioridade: "urgente" | "atencao";
    href: string;
  };
  const atencao: Atencao[] = [];

  canhotosPendentes.forEach((c) => {
    const dias = diasDesde(c.data_retencao);
    atencao.push({
      id: `canhoto-${c.id}`,
      titulo: dias > 7 ? "Canhoto retido" : "Canhoto pendente",
      subtitulo: `${c.fornecedor} • retido ${formatDate(c.data_retencao)}`,
      dias,
      prioridade: dias > 7 ? "urgente" : "atencao",
      href: "/canhotos",
    });
  });

  pagamentosPendentes.forEach((p) => {
    const venc = p.vencimento;
    const vencido = !!(venc && venc < hojeStr);
    const dias = venc ? diasDesde(venc) : 0;
    atencao.push({
      id: `pag-${p.id}`,
      titulo: vencido ? "Pagamento vencido" : "Pagamento pendente",
      subtitulo: venc ? `Vencimento ${formatDate(venc)}` : "Sem vencimento",
      dias,
      prioridade: vencido ? "urgente" : "atencao",
      href: "/canhotos",
    });
  });

  devolucoesEmAndamento.forEach((n) => {
    const dias = diasDesde(n.data_cadastro);
    if (dias > 7) {
      atencao.push({
        id: `nota-${n.id}`,
        titulo: "Devolução sem movimentação",
        subtitulo: `${n.fornecedor} • cadastrada ${formatDate(n.data_cadastro)}`,
        dias,
        prioridade: "urgente",
        href: `/notas/${n.id}`,
      });
    }
  });

  // Ordena da mais antiga para a mais recente
  atencao.sort((a, b) => b.dias - a.dias);
  const atencaoLista = atencao.slice(0, 8);



  return (
    <div className="space-y-6">
      <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 sm:flex sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight truncate">Dashboard</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Resumo das suas notas fiscais de devolução
          </p>
        </div>
        <Button asChild size="lg" className="shrink-0">
          <Link to="/notas/nova">
            <Plus className="h-4 w-4 mr-1.5" /> Nova nota
          </Link>
        </Button>
      </header>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total de notas" value={totalNotas} icon={FileText} accent="primary" loading={isLoading} />
        <StatCard label="Fornecedores" value={totalFornecedores} icon={Building2} accent="chart-2" loading={isLoading} />
        <StatCard label="Devoluções este mês" value={totalMesAtual} icon={RotateCcw} accent="chart-3" loading={isLoading} />
        <StatCard
          label="Média/mês (6m)"
          value={Math.round(meses.reduce((a, b) => a + b.total, 0) / 6)}
          icon={TrendingUp}
          accent="chart-4"
          loading={isLoading}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Notas hoje" value={notasHoje} icon={Calendar} accent="primary" loading={isLoading} />
        <StatCard label="Notas no mês" value={notasMes} icon={FileText} accent="chart-2" loading={isLoading} />
        <StatCard label="Canhotos retidos" value={canhotosPendentes.length} icon={Receipt} accent="chart-3" loading={isLoading} />
        <StatCard label="Pagamentos pendentes" value={pagamentosPendentes.length} icon={DollarSign} accent="chart-4" loading={isLoading} />
        <StatCard
          label="Processos pendentes"
          value={processosPendentes}
          hint="Canhotos + pagamentos + devoluções"
          icon={AlertTriangle}
          accent="chart-3"
          loading={isLoading}
        />
        <StatCard label="Finalizadas no mês" value={finalizadasMes} icon={CheckCircle2} accent="chart-2" loading={isLoading} />
        <StatCard
          label="Fornecedor com + ocorrências"
          value={fornecedorTop?.total ?? 0}
          hint={fornecedorTop?.fornecedor}
          icon={Building2}
          accent="primary"
          loading={isLoading}
        />
      </div>

      <ChartCard
        title="O que precisa da minha atenção hoje"
        subtitle="Ordenado da pendência mais antiga para a mais recente"
      >
        {atencaoLista.length === 0 ? (
          <div className="py-8 text-center text-sm text-muted-foreground flex flex-col items-center gap-2">
            <CheckCircle2 className="h-6 w-6 text-emerald-500" />
            Tudo em dia. Nenhum item pendente no momento.
          </div>
        ) : (
          <ul className="divide-y">
            {atencaoLista.map((a) => {
              const cor =
                a.prioridade === "urgente"
                  ? "bg-red-500"
                  : "bg-amber-500";
              const Icon = a.prioridade === "urgente" ? AlertTriangle : Clock;
              return (
                <li key={a.id}>
                  <a
                    href={a.href}
                    className="flex items-center gap-3 py-3 px-1 -mx-1 rounded-lg hover:bg-accent/40 transition-colors"
                  >
                    <span className={`h-2.5 w-2.5 rounded-full shrink-0 ${cor}`} aria-hidden />
                    <Icon className={`h-4 w-4 shrink-0 ${a.prioridade === "urgente" ? "text-red-500" : "text-amber-500"}`} />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium truncate">{a.titulo}</div>
                      <div className="text-xs text-muted-foreground truncate">{a.subtitulo}</div>
                    </div>
                    <div className="text-right text-xs shrink-0">
                      <div className={`font-semibold ${a.prioridade === "urgente" ? "text-red-500" : "text-amber-600"}`}>
                        {a.dias === 0 ? "hoje" : `${a.dias}d`}
                      </div>
                      <div className="text-muted-foreground">em aberto</div>
                    </div>
                    <ArrowRight className="h-4 w-4 text-muted-foreground shrink-0" />
                  </a>
                </li>
              );
            })}
          </ul>
        )}
      </ChartCard>


      <div className="grid gap-6 lg:grid-cols-2">
        <ChartCard title="Devoluções por mês" subtitle="Últimos 6 meses">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={meses}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: "var(--color-muted-foreground)", fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis allowDecimals={false} tick={{ fill: "var(--color-muted-foreground)", fontSize: 12 }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    background: "var(--color-card)",
                    border: "1px solid var(--color-border)",
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="total" fill="var(--color-primary)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </ChartCard>

        <ChartCard title="Devoluções por fornecedor" subtitle="Top 6 — passe o mouse para ver o nome completo">
          <div className="h-64">
            {porFornecedor.length === 0 ? (
              <EmptyChart />
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={porFornecedor.map((f) => ({ ...f, label: abreviarFornecedor(f.fornecedor) }))}
                  layout="vertical"
                  margin={{ left: 10 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" horizontal={false} />
                  <XAxis type="number" allowDecimals={false} tick={{ fill: "var(--color-muted-foreground)", fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis type="category" dataKey="label" width={120} tick={{ fill: "var(--color-muted-foreground)", fontSize: 12 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    cursor={{ fill: "var(--color-accent)", opacity: 0.3 }}
                    contentStyle={{
                      background: "var(--color-card)",
                      border: "1px solid var(--color-border)",
                      borderRadius: 8,
                      fontSize: 12,
                    }}
                    content={<FornecedorTooltip />}
                  />
                  <Bar dataKey="total" fill="var(--color-chart-2)" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </ChartCard>
      </div>

      <ChartCard
        title="Últimas notas cadastradas"
        subtitle="As 5 mais recentes"
        action={
          <Button asChild variant="ghost" size="sm">
            <Link to="/notas">
              Ver todas <ArrowRight className="h-3.5 w-3.5 ml-1" />
            </Link>
          </Button>
        }
      >
        {ultimas.length === 0 ? (
          <div className="py-12 text-center text-sm text-muted-foreground">
            Nenhuma nota cadastrada ainda.{" "}
            <Link to="/notas/nova" className="text-primary font-medium hover:underline">
              Cadastrar a primeira
            </Link>
          </div>
        ) : (
          <ul className="divide-y">
            {ultimas.map((n) => (
              <li key={n.id}>
                <Link to="/notas/$id" params={{ id: n.id }} className="flex items-center gap-4 py-3 px-1 -mx-1 rounded-lg hover:bg-accent/40 transition-colors">
                  <div className="grid h-10 w-10 place-items-center rounded-lg bg-primary/10 text-primary shrink-0">
                    <FileText className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-medium truncate">{n.fornecedor}</span>
                      {n.numero_nota && (
                        <span className="text-xs font-mono px-1.5 py-0.5 rounded bg-muted text-muted-foreground shrink-0">
                          NF {n.numero_nota}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-muted-foreground truncate">{n.motivo_devolucao}</div>
                  </div>
                  <div className="text-right text-xs text-muted-foreground shrink-0">
                    <div>Emissão {formatDate(n.data_emissao)}</div>
                    <div className="mt-0.5">Cadastro {formatDateTime(n.data_cadastro)}</div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </ChartCard>
    </div>
  );
}

function StatCard({
  label,
  value,
  icon: Icon,
  accent,
  loading,
  hint,
}: {
  label: string;
  value: number;
  icon: React.ComponentType<{ className?: string }>;
  accent: "primary" | "chart-2" | "chart-3" | "chart-4";
  loading?: boolean;
  hint?: string;
}) {
  const accentBg: Record<string, string> = {
    primary: "bg-primary/10 text-primary",
    "chart-2": "bg-[color:var(--color-chart-2)]/15 text-[color:var(--color-chart-2)]",
    "chart-3": "bg-[color:var(--color-chart-3)]/15 text-[color:var(--color-chart-3)]",
    "chart-4": "bg-[color:var(--color-chart-4)]/15 text-[color:var(--color-chart-4)]",
  };
  return (
    <div className="rounded-xl border bg-card p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-sm text-muted-foreground truncate">{label}</div>
          <div className="text-3xl font-bold mt-1">{loading ? "—" : value}</div>
          {hint && <div className="text-xs text-muted-foreground truncate mt-1">{hint}</div>}
        </div>
        <div className={`grid h-10 w-10 place-items-center rounded-lg shrink-0 ${accentBg[accent]}`}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </div>
  );
}

function ChartCard({
  title,
  subtitle,
  children,
  action,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border bg-card p-5 shadow-sm">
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

function FornecedorTooltip({ active, payload }: TooltipProps<number, string>) {
  if (!active || !payload || !payload.length) return null;
  const p = payload[0].payload as { fornecedor: string; total: number };
  return (
    <div className="rounded-lg border bg-card px-3 py-2 shadow-sm text-xs max-w-[240px]">
      <div className="font-medium break-words whitespace-normal">{p.fornecedor}</div>
      <div className="text-muted-foreground mt-0.5">{p.total} devolução{p.total === 1 ? "" : "es"}</div>
    </div>
  );
}

function EmptyChart() {
  return (
    <div className="h-full grid place-items-center text-sm text-muted-foreground">
      Sem dados ainda.
    </div>
  );
}
