import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Plus, Truck, FileText, Building2, Package, Clock, Timer, FileWarning, DollarSign, ChevronDown, Search } from "lucide-react";
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from "recharts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { cargasService, indicadoresService } from "@/services";
import { formatMinutos, temposCarga, type CargaStatus } from "@/lib/cargas";
import { normalizeSearch } from "@/lib/notas";
import { TempoPatio } from "@/components/carga-ui";
import { CargaDetalhe } from "@/components/carga-detalhe";
import { CargaNovaForm } from "@/components/carga-nova-form";
import { PainelFiscal } from "@/components/painel-fiscal";
import { cn } from "@/lib/utils";

const PERIODOS = { hoje: "Hoje", "7d": "7 dias", "30d": "30 dias" } as const;
type Periodo = keyof typeof PERIODOS;

export const Route = createFileRoute("/_authenticated/recebimento")({
  validateSearch: (s: Record<string, unknown>): { periodo?: string; carga?: string; nova?: boolean } => ({
    ...(typeof s["periodo"] === "string" ? { periodo: s["periodo"] } : {}),
    ...(typeof s["carga"] === "string" ? { carga: s["carga"] } : {}),
    ...(s["nova"] === true || s["nova"] === "true" ? { nova: true } : {}),
  }),
  head: () => ({ meta: [{ title: "Recebimento — NotaFiscal" }, { name: "description", content: "Cargas do dia, tempos do recebimento e notas de devolução." }] }),
  component: Recebimento,
});

const COLUNAS: { titulo: string; status: CargaStatus[] }[] = [
  { titulo: "Aguardando", status: ["aguardando_triagem"] },
  { titulo: "Triagem fiscal", status: ["em_triagem"] },
  { titulo: "Doca / conferência", status: ["em_doca", "em_conferencia"] },
  { titulo: "Divergência", status: ["com_divergencia"] },
  { titulo: "Finalizadas", status: ["finalizada"] },
];

function intervalo(p: Periodo) {
  const desde = new Date();
  desde.setHours(0, 0, 0, 0);
  if (p === "7d") desde.setDate(desde.getDate() - 6);
  if (p === "30d") desde.setDate(desde.getDate() - 29);
  return { desde: desde.toISOString(), ate: new Date().toISOString() };
}

function Recebimento() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { user } = Route.useRouteContext();
  const periodo: Periodo = search.periodo && search.periodo in PERIODOS ? (search.periodo as Periodo) : "hoje";
  const { desde, ate } = intervalo(periodo);
  const [busca, setBusca] = useState("");
  const [agora, setAgora] = useState(() => new Date().toISOString());
  useEffect(() => {
    const t = setInterval(() => setAgora(new Date().toISOString()), 60000);
    return () => clearInterval(t);
  }, []);

  const { data: d, isLoading: carregandoKpi } = useQuery({
    queryKey: ["cargas", "painel", periodo],
    queryFn: () => indicadoresService.painel(desde, ate),
  });
  const { data: cargas = [], isLoading } = useQuery({
    queryKey: ["cargas", "quadro", periodo],
    queryFn: async () => {
      const [abertas, periodoLista] = await Promise.all([cargasService.listar({ abertas: true }), cargasService.listar({ desde })]);
      const m = new Map(abertas.map((c) => [c.id, c]));
      for (const c of periodoLista) if (c.status === "finalizada") m.set(c.id, c);
      return [...m.values()];
    },
    refetchInterval: 30000,
  });
  const { data: notas = [] } = useQuery({
    queryKey: ["cargas", "quadro", "notas", cargas.map((c) => c.id).join(",")],
    queryFn: () => cargasService.notasPorCargas(cargas.map((c) => c.id)),
    enabled: cargas.length > 0,
  });
  const notasPorCarga = new Map<string, number>();
  for (const n of notas) if (n.carga_id) notasPorCarga.set(n.carga_id, (notasPorCarga.get(n.carga_id) ?? 0) + 1);

  const termo = normalizeSearch(busca);
  const filtradas = termo ? cargas.filter((c) => normalizeSearch(`${c.fornecedor} ${c.placa ?? ""}`).includes(termo)) : cargas;
  const fecharPainel = () => navigate({ to: ".", search: (p) => ({ ...p, carga: undefined, nova: undefined }) });
  const abrirCarga = (id: string) => navigate({ to: ".", search: (p) => ({ ...p, carga: id, nova: undefined }) });

  return (
    <div className="space-y-6">
      <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 sm:flex sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight truncate">Recebimento</h1>
          <p className="text-sm text-muted-foreground mt-1">Cargas em andamento, tempos e devoluções</p>
        </div>
        <Button size="lg" className="shrink-0" onClick={() => navigate({ to: ".", search: (p) => ({ ...p, nova: true, carga: undefined }) })}>
          <Plus className="h-4 w-4 mr-1.5" /> Registrar chegada
        </Button>
      </header>

      <div className="flex flex-wrap items-center gap-2">
        {(Object.keys(PERIODOS) as Periodo[]).map((p) => (
          <Button key={p} size="sm" variant={p === periodo ? "default" : "outline"} onClick={() => navigate({ to: ".", search: (s) => ({ ...s, periodo: p }) })}>
            {PERIODOS[p]}
          </Button>
        ))}
      </div>

      <div className="grid gap-3 grid-cols-2 md:grid-cols-3 xl:grid-cols-6">
        <Kpi label="Fornecedores recebidos" value={d?.fornecedoresRecebidos} icon={Building2} loading={carregandoKpi} />
        <Kpi label="Volumes" value={d?.volumes.toLocaleString("pt-BR")} icon={Package} loading={carregandoKpi} />
        <Kpi label="Liberação fiscal média" hint="Chegada → doca liberada" value={formatMinutos(d?.mediaTratativa)} icon={Clock} loading={carregandoKpi} />
        <Kpi label="Conferência média" value={formatMinutos(d?.mediaConferencia)} icon={Timer} loading={carregandoKpi} />
        <Kpi label="Valor devolvido" value={d?.valorRecusado.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })} icon={DollarSign} loading={carregandoKpi} />
        <Link to="/notas" className="block rounded-xl transition-colors hover:ring-2 hover:ring-primary/40">
          <Kpi label="Notas de devolução abertas" hint="Todas, sem crédito concluído" value={d?.notasAbertas} icon={FileWarning} loading={carregandoKpi} />
        </Link>
      </div>

      <section className="space-y-3">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
          <h2 className="font-semibold min-w-0 truncate">Quadro de cargas</h2>
          <div className="relative w-48 sm:w-64 shrink-0">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input aria-label="Buscar carga" placeholder="Fornecedor ou placa" value={busca} onChange={(e) => setBusca(e.target.value)} className="pl-8" />
          </div>
        </div>
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
          {COLUNAS.map((col) => {
            const lista = filtradas.filter((c) => col.status.includes(c.status)).sort((a, b) => a.chegada_em.localeCompare(b.chegada_em));
            return (
              <div key={col.titulo} className="rounded-xl border bg-muted/30 p-3 space-y-2 min-h-32">
                <h3 className="flex items-center justify-between text-sm font-semibold">
                  <span className="truncate">{col.titulo}</span>
                  <span className="rounded-full bg-background px-2 text-xs tabular-nums">{lista.length}</span>
                </h3>
                {isLoading && <p className="text-xs text-muted-foreground">Carregando…</p>}
                {!isLoading && lista.length === 0 && <p className="text-xs text-muted-foreground">Nenhuma carga</p>}
                {lista.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => abrirCarga(c.id)}
                    className={cn("block w-full text-left rounded-lg border bg-card p-3 shadow-xs transition-colors hover:border-primary", search.carga === c.id && "border-primary")}
                  >
                    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
                      <p className="font-semibold text-sm truncate">{c.fornecedor}</p>
                      <TempoPatio minutos={temposCarga(c, agora).patio} />
                    </div>
                    <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1"><Truck className="h-3 w-3" />{c.placa || "sem placa"}</span>
                      <span className="inline-flex items-center gap-1"><FileText className="h-3 w-3" />{notasPorCarga.get(c.id) ?? 0} NF</span>
                      {c.doca && <span>Doca {c.doca}</span>}
                    </div>
                  </button>
                ))}
              </div>
            );
          })}
        </div>
      </section>

      <Secao titulo="Análise do período">
        <div className="grid gap-6 lg:grid-cols-2">
          <Grafico titulo="Tempos médios por dia (min)" vazio={!d?.porDia.length}>
            <LineChart data={d?.porDia ?? []}>
              <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
              <XAxis dataKey="dia" fontSize={12} /><YAxis fontSize={12} /><Tooltip /><Legend />
              <Line dataKey="tratativa" name="Liberação fiscal" stroke="var(--color-chart-1)" strokeWidth={2} />
              <Line dataKey="conferencia" name="Conferência" stroke="var(--color-chart-2)" strokeWidth={2} />
            </LineChart>
          </Grafico>
          <Grafico titulo="Fornecedores com mais devoluções" vazio={!d?.ofensores.length}>
            <BarChart data={d?.ofensores ?? []} layout="vertical" margin={{ left: 20 }}>
              <XAxis type="number" allowDecimals={false} fontSize={12} /><YAxis type="category" dataKey="nome" width={120} fontSize={11} /><Tooltip />
              <Bar dataKey="total" name="Notas" fill="var(--color-destructive)" radius={4} />
            </BarChart>
          </Grafico>
          <Grafico titulo="Motivos de devolução" vazio={!d?.motivos.length}>
            <BarChart data={d?.motivos ?? []} layout="vertical" margin={{ left: 20 }}>
              <XAxis type="number" allowDecimals={false} fontSize={12} /><YAxis type="category" dataKey="nome" width={150} fontSize={11} /><Tooltip />
              <Bar dataKey="total" name="Notas" fill="var(--color-chart-4)" radius={4} />
            </BarChart>
          </Grafico>
          <Grafico titulo="Conferência média por conferente (min)" vazio={!d?.porConferente.length}>
            <BarChart data={d?.porConferente ?? []}>
              <XAxis dataKey="nome" fontSize={12} /><YAxis fontSize={12} /><Tooltip />
              <Bar dataKey="minutos" name="Minutos" fill="var(--color-chart-3)" radius={4} />
            </BarChart>
          </Grafico>
        </div>
      </Secao>

      <Secao titulo="Controle fiscal (canhotos e pagamentos)">
        <PainelFiscal />
      </Secao>

      <Sheet open={!!search.carga || !!search.nova} onOpenChange={(o) => !o && fecharPainel()}>
        <SheetContent className="w-full sm:max-w-xl overflow-y-auto">
          <SheetHeader><SheetTitle>{search.nova ? "Registrar chegada" : "Carga"}</SheetTitle></SheetHeader>
          <div className="mt-4">
            {search.nova ? (
              <CargaNovaForm userId={user?.id ?? ""} onCriada={abrirCarga} onCancelar={fecharPainel} />
            ) : search.carga ? (
              <CargaDetalhe cargaId={search.carga} onRemovida={fecharPainel} />
            ) : null}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}

function Secao({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <Collapsible className="rounded-xl border bg-card">
      <CollapsibleTrigger className="group flex w-full items-center justify-between p-4 font-semibold">
        {titulo}
        <ChevronDown className="h-4 w-4 transition-transform group-data-[state=open]:rotate-180" />
      </CollapsibleTrigger>
      <CollapsibleContent className="border-t p-4">{children}</CollapsibleContent>
    </Collapsible>
  );
}

function Kpi({ label, value, hint, icon: Icon, loading }: { label: string; value: string | number | undefined | null; hint?: string; icon: React.ComponentType<{ className?: string }>; loading: boolean }) {
  return (
    <div className="h-full rounded-xl border bg-card p-4">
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
    <section className="rounded-xl border p-4">
      <h3 className="font-semibold mb-4">{titulo}</h3>
      <div className="h-64">
        {vazio ? <p className="flex h-full items-center justify-center text-sm text-muted-foreground">Sem dados no período</p> : <ResponsiveContainer width="100%" height="100%">{children}</ResponsiveContainer>}
      </div>
    </section>
  );
}
