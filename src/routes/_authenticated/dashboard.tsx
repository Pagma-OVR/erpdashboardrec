import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Truck, Building2, FileText, Package, Clock, Timer, Warehouse, CheckCircle2, DollarSign, Receipt } from "lucide-react";
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from "recharts";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { indicadoresService } from "@/services";
import { formatMinutos } from "@/lib/cargas";
import { PainelFiscal } from "@/components/painel-fiscal";
import { cn } from "@/lib/utils";

const PERIODOS = { hoje: "Hoje", "7d": "7 dias", "30d": "30 dias", mes: "Este mês" } as const;
type Periodo = keyof typeof PERIODOS;

export const Route = createFileRoute("/_authenticated/dashboard")({
  validateSearch: (s: Record<string, unknown>): { periodo?: string; aba?: string } => ({
    ...(typeof s["periodo"] === "string" ? { periodo: s["periodo"] } : {}),
    ...(typeof s["aba"] === "string" ? { aba: s["aba"] } : {}),
  }),
  head: () => ({ meta: [{ title: "Painel do Recebimento — NotaFiscal" }, { name: "description", content: "Indicadores do recebimento e controle fiscal." }] }),
  component: Dashboard,
});

function intervalo(p: Periodo) {
  const ate = new Date();
  const desde = new Date();
  desde.setHours(0, 0, 0, 0);
  if (p === "7d") desde.setDate(desde.getDate() - 6);
  if (p === "30d") desde.setDate(desde.getDate() - 29);
  if (p === "mes") desde.setDate(1);
  return { desde: desde.toISOString(), ate: ate.toISOString() };
}

function Dashboard() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const periodo: Periodo = search.periodo && search.periodo in PERIODOS ? (search.periodo as Periodo) : "7d";
  const aba = search.aba === "fiscal" ? "fiscal" : "recebimento";
  const { desde, ate } = intervalo(periodo);
  const { data: d, isLoading } = useQuery({
    queryKey: ["cargas", "painel", periodo],
    queryFn: () => indicadoresService.painel(desde, ate),
    enabled: aba === "recebimento",
  });

  return (
    <Tabs value={aba} onValueChange={(v) => navigate({ to: ".", search: (p) => ({ ...p, aba: v }) })} className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Painel do Recebimento</h1>
          <p className="text-sm text-muted-foreground mt-1">Cargas, tempos e devoluções do setor</p>
        </div>
        <TabsList>
          <TabsTrigger value="recebimento">Recebimento</TabsTrigger>
          <TabsTrigger value="fiscal">Fiscal</TabsTrigger>
        </TabsList>
      </header>

      <TabsContent value="recebimento" className="space-y-6">
        <div className="flex flex-wrap items-center gap-2">
          {(Object.keys(PERIODOS) as Periodo[]).map((p) => (
            <Button key={p} size="sm" variant={p === periodo ? "default" : "outline"} onClick={() => navigate({ to: ".", search: (s) => ({ ...s, periodo: p }) })}>
              {PERIODOS[p]}
            </Button>
          ))}
          <Button size="sm" variant="ghost" asChild className="ml-auto"><Link to="/patio"><Warehouse className="h-4 w-4 mr-1" /> Ver pátio</Link></Button>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Kpi label="Cargas recebidas" value={d?.totalCargas} icon={Truck} loading={isLoading} />
          <Kpi label="Fornecedores recebidos" value={d?.fornecedoresRecebidos} icon={Building2} loading={isLoading} />
          <Kpi label="Notas fiscais" value={d?.totalNotas} icon={FileText} loading={isLoading} />
          <Kpi label="Volumes recebidos" value={d?.volumes.toLocaleString("pt-BR")} icon={Package} loading={isLoading} />
          <Kpi label="Tratativa fiscal média" hint="Chegada → liberação da doca" value={formatMinutos(d?.mediaTratativa)} icon={Clock} loading={isLoading} />
          <Kpi label="Conferência média" value={formatMinutos(d?.mediaConferencia)} icon={Timer} loading={isLoading} />
          <Kpi label="Tempo médio de pátio" value={formatMinutos(d?.mediaPatio)} icon={Warehouse} loading={isLoading} />
          <Kpi label="Cargas sem divergência" value={d?.otif == null ? "—" : `${d.otif}%`} icon={CheckCircle2} loading={isLoading} />
          <Kpi label="Valor recusado" value={d?.valorRecusado.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })} icon={DollarSign} loading={isLoading} />
          <Kpi label="Canhotos pendentes" hint="Em cargas finalizadas" value={d?.canhotosPendentes} icon={Receipt} loading={isLoading} />
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <Grafico titulo="Tempos médios por dia (min)" vazio={!d?.porDia.length}>
            <LineChart data={d?.porDia ?? []}>
              <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
              <XAxis dataKey="dia" fontSize={12} /><YAxis fontSize={12} /><Tooltip /><Legend />
              <Line dataKey="tratativa" name="Tratativa fiscal" stroke="var(--color-chart-1)" strokeWidth={2} />
              <Line dataKey="conferencia" name="Conferência" stroke="var(--color-chart-2)" strokeWidth={2} />
            </LineChart>
          </Grafico>
          <Grafico titulo="Fornecedores com mais recusas" vazio={!d?.ofensores.length}>
            <BarChart data={d?.ofensores ?? []} layout="vertical" margin={{ left: 20 }}>
              <XAxis type="number" allowDecimals={false} fontSize={12} /><YAxis type="category" dataKey="nome" width={120} fontSize={11} /><Tooltip />
              <Bar dataKey="total" name="Recusas" fill="var(--color-destructive)" radius={4} />
            </BarChart>
          </Grafico>
          <Grafico titulo="Motivos de devolução" vazio={!d?.motivos.length}>
            <BarChart data={d?.motivos ?? []} layout="vertical" margin={{ left: 20 }}>
              <XAxis type="number" allowDecimals={false} fontSize={12} /><YAxis type="category" dataKey="nome" width={150} fontSize={11} /><Tooltip />
              <Bar dataKey="total" name="Ocorrências" fill="var(--color-chart-4)" radius={4} />
            </BarChart>
          </Grafico>
          <Grafico titulo="Conferência média por tipo de veículo (min)" vazio={!d?.porVeiculo.length}>
            <BarChart data={d?.porVeiculo ?? []}>
              <XAxis dataKey="nome" fontSize={12} /><YAxis fontSize={12} /><Tooltip />
              <Bar dataKey="minutos" name="Minutos" fill="var(--color-chart-2)" radius={4} />
            </BarChart>
          </Grafico>
          <Grafico titulo="Conferência média por conferente (min)" vazio={!d?.porConferente.length}>
            <BarChart data={d?.porConferente ?? []}>
              <XAxis dataKey="nome" fontSize={12} /><YAxis fontSize={12} /><Tooltip />
              <Bar dataKey="minutos" name="Minutos" fill="var(--color-chart-3)" radius={4} />
            </BarChart>
          </Grafico>
        </div>
      </TabsContent>

      <TabsContent value="fiscal"><PainelFiscal /></TabsContent>
    </Tabs>
  );
}

function Kpi({ label, value, hint, icon: Icon, loading }: { label: string; value: string | number | undefined | null; hint?: string; icon: React.ComponentType<{ className?: string }>; loading: boolean }) {
  return (
    <div className="rounded-xl border bg-card p-4">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        <Icon className="h-4 w-4 text-muted-foreground shrink-0" />
      </div>
      <p className={cn("mt-2 text-2xl font-bold tabular-nums", loading && "animate-pulse text-muted-foreground")}>{loading ? "…" : (value ?? "—")}</p>
      {hint && <p className="text-xs text-muted-foreground mt-1">{hint}</p>}
    </div>
  );
}

function Grafico({ titulo, vazio, children }: { titulo: string; vazio: boolean; children: React.ReactElement }) {
  return (
    <section className="rounded-xl border bg-card p-5">
      <h2 className="font-semibold mb-4">{titulo}</h2>
      <div className="h-64">
        {vazio ? <p className="flex h-full items-center justify-center text-sm text-muted-foreground">Sem dados no período</p> : <ResponsiveContainer width="100%" height="100%">{children}</ResponsiveContainer>}
      </div>
    </section>
  );
}
