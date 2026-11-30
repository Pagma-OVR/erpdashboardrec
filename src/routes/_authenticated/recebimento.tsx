import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Plus, Truck, Building2, Package, Clock, Timer, FileWarning, Banknote, ChevronDown, Search, ArrowUp, ArrowDown, CalendarDays, TriangleAlert, RotateCw, FlaskConical, X } from "lucide-react";
import { toast } from "sonner";
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from "recharts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { cargasService, indicadoresService } from "@/services";
import type { Carga } from "@/services/cargas.service";
import { formatMinutos, CARGA_STATUS_LABEL, type CargaStatus } from "@/lib/cargas";
import { cargasExemplo, type PreviewDataMode } from "@/lib/recebimento-exemplos";
import { normalizeSearch } from "@/lib/notas";
import { pageHead } from "@/lib/page-head";
import { CargaQuadro } from "@/components/carga-quadro";
import { CargaDetalhe } from "@/components/carga-detalhe";
import { CargaNovaForm } from "@/components/carga-nova-form";
import { CargaStatusBadge } from "@/components/carga-ui";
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
  head: () => pageHead("Recebimento", "Recebimento e devoluções dos Supermercados Mambo: cargas, liberação fiscal, docas e conferência."),
  component: Recebimento,
});
function intervalo(p: Periodo) {
  const desde = new Date(); desde.setHours(0, 0, 0, 0);
  if (p === "7d") desde.setDate(desde.getDate() - 6);
  if (p === "30d") desde.setDate(desde.getDate() - 29);
  return { desde: desde.toISOString(), ate: new Date().toISOString() };
}
function Recebimento() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { user } = Route.useRouteContext();
  const qc = useQueryClient();
  const periodo: Periodo = search.periodo && search.periodo in PERIODOS ? (search.periodo as Periodo) : "hoje";
  const { desde, ate } = intervalo(periodo);
  const previousStart = new Date(desde); const previousEnd = new Date(ate);
  const days = periodo === "hoje" ? 1 : periodo === "7d" ? 7 : 30;
  previousStart.setDate(previousStart.getDate() - days); previousEnd.setDate(previousEnd.getDate() - days);
  const [busca, setBusca] = useState("");
  const [agora, setAgora] = useState(() => new Date().toISOString());
  const [mode, setMode] = useState<PreviewDataMode>("real");
  const [exampleOpen, setExampleOpen] = useState<Carga | null>(null);
  const [move, setMove] = useState<{ carga: Carga; status: CargaStatus } | null>(null);
  const preview = mode !== "real";
  useEffect(() => { const t = setInterval(() => setAgora(new Date().toISOString()), 60000); return () => clearInterval(t); }, []);
  const { data: d, isLoading: carregandoKpi, error: kpiError, refetch: retryKpi } = useQuery({ queryKey: ["cargas", "painel", periodo], queryFn: () => indicadoresService.painel(desde, ate) });
  const { data: previous } = useQuery({ queryKey: ["cargas", "painel-anterior", periodo], queryFn: () => indicadoresService.painel(previousStart.toISOString(), previousEnd.toISOString()), enabled: !preview });
  const { data: cargas = [], isLoading, error: boardError, refetch: retryBoard } = useQuery({
    queryKey: ["cargas", "quadro", periodo],
    queryFn: async () => {
      const [abertas, periodoLista] = await Promise.all([cargasService.listar({ abertas: true }), cargasService.listar({ desde })]);
      const m = new Map(abertas.map((c) => [c.id, c]));
      for (const c of periodoLista) if (c.status === "finalizada") m.set(c.id, c);
      return [...m.values()];
    }, refetchInterval: 30000,
  });
  const { data: notas = [] } = useQuery({ queryKey: ["cargas", "quadro", "notas", cargas.map((c) => c.id).join(",")], queryFn: () => cargasService.notasPorCargas(cargas.map((c) => c.id)), enabled: cargas.length > 0 });
  const notasPorCarga = new Map<string, number>();
  for (const n of notas) if (n.carga_id) notasPorCarga.set(n.carga_id, (notasPorCarga.get(n.carga_id) ?? 0) + 1);
  const shown = mode === "empty" ? [] : preview ? cargasExemplo(agora, mode === "stress") : cargas;
  if (preview) for (const c of shown) notasPorCarga.set(c.id, mode === "stress" ? 999 : 3);
  const painel = preview ? { fornecedoresRecebidos: shown.length, volumes: shown.reduce((s, c) => s + (c.volumes ?? 0), 0), mediaTratativa: shown.length ? 24 : null, mediaConferencia: shown.length ? 46 : null, valorRecusado: mode === "empty" ? 0 : mode === "stress" ? 1234567.89 : 2840.5, notasAbertas: mode === "empty" ? 0 : mode === "stress" ? 999 : 12, porDia: [], ofensores: [], motivos: [], porConferente: [] } : d;
  const termo = normalizeSearch(busca);
  const filtradas = termo ? shown.filter((c) => normalizeSearch(`${c.fornecedor} ${c.placa ?? ""}`).includes(termo)) : shown;
  const fecharPainel = () => navigate({ to: ".", search: (p) => ({ ...p, carga: undefined, nova: undefined }) });
  const abrirCarga = (id: string) => navigate({ to: ".", search: (p) => ({ ...p, carga: id, nova: undefined }) });
  const registrar = () => navigate({ to: ".", search: (p) => ({ ...p, nova: true, carga: undefined }) });
  const avancar = useMutation({
    mutationFn: (p: { carga: Carga; status: CargaStatus }) => cargasService.avancar(p.carga, p.status),
    onSuccess: (_, p) => { qc.invalidateQueries({ queryKey: ["cargas"] }); setMove(null); toast.success(CARGA_STATUS_LABEL[p.status]); },
    onError: (e: Error) => toast.error(e.message),
  });
  return <div className="space-y-7">
    <header className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
      <div className="min-w-0"><p className="mb-1 text-[11px] font-semibold uppercase text-primary">Operação logística</p><h1 className="font-display text-4xl font-semibold leading-tight">Recebimento</h1><p className="mt-1 text-sm text-muted-foreground">Cargas em andamento, tempos e devoluções</p></div>
      <Button size="lg" className="hidden shrink-0 sm:inline-flex" onClick={registrar}><Plus />Registrar chegada</Button>
    </header>
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
      <div className="flex min-w-0 items-center gap-4"><ToggleGroup type="single" value={periodo} onValueChange={(p) => { if (p in PERIODOS) navigate({ to: ".", search: (s) => ({ ...s, periodo: p }) }); }} className="justify-start rounded-md border bg-card p-1" aria-label="Período">{(Object.keys(PERIODOS) as Periodo[]).map((p) => <ToggleGroupItem key={p} value={p} className="h-9 px-4 text-xs font-semibold data-[state=on]:bg-foreground data-[state=on]:text-background">{PERIODOS[p]}</ToggleGroupItem>)}</ToggleGroup><span className="hidden items-center gap-2 text-xs text-muted-foreground xl:inline-flex"><CalendarDays className="h-4 w-4" />{new Date(agora).toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" })}</span></div>
      <Popover><PopoverTrigger asChild><Button size="icon" variant="ghost" title="Dados de exemplo / Pior caso" aria-label="Dados de exemplo / Pior caso" className={cn(preview && "text-primary bg-accent")}><FlaskConical /></Button></PopoverTrigger><PopoverContent align="end" className="w-64"><p className="mb-3 text-sm font-semibold">Dados de exemplo / Pior caso</p><ToggleGroup type="single" value={mode} onValueChange={(v) => { if (["real", "example", "stress", "empty"].includes(v)) { setMode(v as PreviewDataMode); setExampleOpen(null); } }} className="grid grid-cols-2 gap-2">{([{ id: "real", label: "Dados reais" }, { id: "example", label: "Dados de exemplo" }, { id: "stress", label: "Pior caso" }, { id: "empty", label: "Zero itens" }] as const).map((v) => <ToggleGroupItem key={v.id} value={v.id} className="min-h-12 border text-xs">{v.label}</ToggleGroupItem>)}</ToggleGroup></PopoverContent></Popover>
    </div>
    {preview && <div role="status" className="flex items-center gap-2 border-l-2 border-warning bg-warning/10 px-4 py-3 text-xs font-medium text-warning"><FlaskConical className="h-4 w-4 shrink-0" /><span className="min-w-0 flex-1">{mode === "stress" ? "Pior caso" : mode === "empty" ? "Zero itens" : "Dados de exemplo"} · visualização sem gravação</span><Button variant="ghost" size="icon" onClick={() => { setMode("real"); setExampleOpen(null); }} aria-label="Voltar aos dados reais"><X /></Button></div>}
    {!preview && kpiError && <LoadError label="Não foi possível carregar os indicadores." onRetry={() => retryKpi()} />}
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
      <Kpi label="Fornecedores recebidos" value={painel?.fornecedoresRecebidos} raw={painel?.fornecedoresRecebidos} previous={preview ? undefined : previous?.fornecedoresRecebidos} icon={Building2} loading={!preview && carregandoKpi} />
      <Kpi label="Volumes" value={painel?.volumes.toLocaleString("pt-BR")} raw={painel?.volumes} previous={preview ? undefined : previous?.volumes} icon={Package} loading={!preview && carregandoKpi} />
      <Kpi label="Liberação fiscal média" hint="Chegada → doca liberada" value={formatMinutos(painel?.mediaTratativa)} raw={painel?.mediaTratativa} previous={preview ? undefined : previous?.mediaTratativa} icon={Clock} loading={!preview && carregandoKpi} />
      <Kpi label="Conferência média" value={formatMinutos(painel?.mediaConferencia)} raw={painel?.mediaConferencia} previous={preview ? undefined : previous?.mediaConferencia} icon={Timer} loading={!preview && carregandoKpi} />
      <Kpi label="Valor devolvido" value={painel?.valorRecusado.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })} raw={painel?.valorRecusado} previous={preview ? undefined : previous?.valorRecusado} icon={Banknote} loading={!preview && carregandoKpi} />
      <Link to="/notas" className="block rounded-lg focus-visible:ring-2 focus-visible:ring-primary"><Kpi label="Notas de devolução abertas" hint="Todas, sem crédito concluído" value={painel?.notasAbertas} icon={FileWarning} loading={!preview && carregandoKpi} accent /></Link>
    </div>
    <section className="operational-section space-y-5">
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"><div className="flex min-w-0 items-center gap-3"><Truck className="h-5 w-5 shrink-0 text-primary" /><h2 className="font-display text-2xl font-semibold">Quadro de cargas</h2><span className="rounded bg-muted px-2 py-1 text-[11px] font-semibold tabular-nums">{shown.filter((c) => c.status !== "finalizada").length} em andamento</span></div><div className="relative w-full sm:w-64"><Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-muted-foreground" /><Input aria-label="Buscar carga" placeholder="Fornecedor ou placa" value={busca} onChange={(e) => setBusca(e.target.value)} className="bg-card pl-9" /></div></div>
      {!preview && boardError ? <LoadError label="Não foi possível carregar as cargas." onRetry={() => retryBoard()} /> : <CargaQuadro cargas={filtradas} notas={notasPorCarga} agora={agora} loading={!preview && isLoading} {...(search.carga ? { selected: search.carga } : {})} preview={preview} onOpen={(c) => preview ? setExampleOpen(c) : abrirCarga(c.id)} onMove={(carga, status) => setMove({ carga, status })} onRegister={registrar} />}
    </section>
    <Secao titulo="Análise do período"><div className="grid gap-6 lg:grid-cols-2">
      <Grafico titulo="Tempos médios por dia (min)" vazio={!painel?.porDia.length}><LineChart data={painel?.porDia ?? []}><CartesianGrid strokeDasharray="3 3" className="stroke-border" /><XAxis dataKey="dia" fontSize={12} /><YAxis fontSize={12} /><Tooltip /><Legend /><Line dataKey="tratativa" name="Liberação fiscal" stroke="var(--color-chart-1)" strokeWidth={2} /><Line dataKey="conferencia" name="Conferência" stroke="var(--color-chart-2)" strokeWidth={2} /></LineChart></Grafico>
      <Grafico titulo="Fornecedores com mais devoluções" vazio={!painel?.ofensores.length}><BarChart data={painel?.ofensores ?? []} layout="vertical" margin={{ left: 20 }}><XAxis type="number" allowDecimals={false} fontSize={12} /><YAxis type="category" dataKey="nome" width={120} fontSize={11} /><Tooltip /><Bar dataKey="total" name="Notas" fill="var(--color-destructive)" radius={4} /></BarChart></Grafico>
      <Grafico titulo="Motivos de devolução" vazio={!painel?.motivos.length}><BarChart data={painel?.motivos ?? []} layout="vertical" margin={{ left: 20 }}><XAxis type="number" allowDecimals={false} fontSize={12} /><YAxis type="category" dataKey="nome" width={150} fontSize={11} /><Tooltip /><Bar dataKey="total" name="Notas" fill="var(--color-chart-4)" radius={4} /></BarChart></Grafico>
      <Grafico titulo="Conferência média por conferente (min)" vazio={!painel?.porConferente.length}><BarChart data={painel?.porConferente ?? []}><XAxis dataKey="nome" fontSize={12} /><YAxis fontSize={12} /><Tooltip /><Bar dataKey="minutos" name="Minutos" fill="var(--color-chart-3)" radius={4} /></BarChart></Grafico>
    </div></Secao>
    <Secao titulo="Controle fiscal (canhotos e pagamentos)"><PainelFiscal /></Secao>
    <div className="fixed inset-x-0 bottom-0 z-30 border-t bg-card p-3 pb-[max(12px,env(safe-area-inset-bottom))] sm:hidden"><Button size="lg" className="w-full" onClick={registrar}><Plus />Registrar chegada</Button></div>
    <Sheet open={!!search.carga || !!search.nova} onOpenChange={(o) => !o && fecharPainel()}><SheetContent className="w-full overflow-y-auto sm:max-w-xl"><SheetHeader className="border-b pb-5 pr-10 text-left"><SheetTitle className="font-display text-3xl">{search.nova ? "Registrar chegada" : "Detalhes da carga"}</SheetTitle><SheetDescription>Recebimento e devoluções · Mambo</SheetDescription></SheetHeader><div className="mt-5">{search.nova ? <CargaNovaForm userId={user?.id ?? ""} onCriada={abrirCarga} onCancelar={fecharPainel} /> : search.carga ? <CargaDetalhe cargaId={search.carga} onRemovida={fecharPainel} /> : null}</div></SheetContent></Sheet>
    <Dialog open={!!move} onOpenChange={(o) => !o && !avancar.isPending && setMove(null)}><DialogContent><DialogHeader><DialogTitle>Confirmar mudança de etapa</DialogTitle><DialogDescription>{move?.carga.fornecedor}</DialogDescription></DialogHeader>{move && <div className="flex flex-wrap items-center gap-3"><CargaStatusBadge status={move.carga.status} /><span>→</span><CargaStatusBadge status={move.status} /></div>}<DialogFooter><Button variant="outline" onClick={() => setMove(null)} disabled={avancar.isPending}>Cancelar</Button><Button onClick={() => move && avancar.mutate(move)} disabled={avancar.isPending}>{avancar.isPending ? "Salvando…" : "Confirmar etapa"}</Button></DialogFooter></DialogContent></Dialog>
    <Sheet open={!!exampleOpen} onOpenChange={(o) => !o && setExampleOpen(null)}><SheetContent className="w-full overflow-y-auto sm:max-w-xl"><SheetHeader className="pr-10 text-left"><SheetTitle className="break-words text-xl">{exampleOpen?.fornecedor}</SheetTitle><SheetDescription>Dados de exemplo · visualização sem gravação</SheetDescription></SheetHeader>{exampleOpen && <div className="mt-6 space-y-5"><CargaStatusBadge status={exampleOpen.status} /><p className="break-words text-sm [overflow-wrap:anywhere]">{exampleOpen.placa}</p><div className="grid grid-cols-2 gap-3 border-y py-5"><div><p className="text-xs text-muted-foreground">Volumes</p><p className="kpi-value text-3xl">{exampleOpen.volumes?.toLocaleString("pt-BR")}</p></div><div><p className="text-xs text-muted-foreground">Doca</p><p className="kpi-value text-3xl">{exampleOpen.doca ?? "—"}</p></div></div><p className="break-words text-sm text-muted-foreground [overflow-wrap:anywhere]">{exampleOpen.observacoes}</p></div>}</SheetContent></Sheet>
  </div>;
}
function LoadError({ label, onRetry }: { label: string; onRetry: () => void }) {
  return <div role="alert" className="flex flex-wrap items-center gap-3 border-l-2 border-destructive bg-destructive/5 p-4"><TriangleAlert className="h-5 w-5 text-destructive" /><p className="min-w-0 flex-1 text-sm">{label}</p><Button variant="outline" size="sm" onClick={onRetry}><RotateCw />Tentar novamente</Button></div>;
}
function Secao({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return <Collapsible className="operational-section"><CollapsibleTrigger asChild><Button variant="ghost" className="group h-12 w-full justify-between px-0 text-base font-semibold hover:bg-transparent">{titulo}<ChevronDown className="h-4 w-4 transition-transform group-data-[state=open]:rotate-180" /></Button></CollapsibleTrigger><CollapsibleContent className="pt-5">{children}</CollapsibleContent></Collapsible>;
}
function Kpi({ label, value, raw, previous, hint, icon: Icon, loading, accent = false }: { label: string; value: string | number | null | undefined; raw?: number | null | undefined; previous?: number | null | undefined; hint?: string; icon: React.ComponentType<{ className?: string }>; loading: boolean; accent?: boolean }) {
  const delta = raw != null && previous != null && previous > 0 ? Math.round((raw - previous) / previous * 100) : null;
  return <div className={cn("enter-item flex h-full min-h-36 min-w-0 flex-col rounded-lg border bg-card px-5 py-4 shadow-panel", accent && "border-primary/30")}>
    <div className="flex items-center gap-3"><div className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-md", accent ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground")}><Icon className="h-4 w-4" /></div><p className="min-w-0 text-xs font-medium text-muted-foreground">{label}</p></div>
    {loading ? <Skeleton className="my-3 h-9 w-28" /> : <p className={cn("kpi-value mt-3 break-words text-[38px] [overflow-wrap:anywhere]", accent && "text-primary")}>{value ?? "—"}</p>}
    <div className="mt-2 flex min-h-4 flex-wrap items-center gap-x-2 gap-y-1 text-[10px] font-medium text-muted-foreground">{delta != null ? <><span className="inline-flex items-center gap-0.5 text-foreground">{delta >= 0 ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />}{Math.abs(delta)}%</span><span>vs. período anterior</span></> : <span>{hint ?? "No período selecionado"}</span>}</div>
  </div>;
}
function Grafico({ titulo, vazio, children }: { titulo: string; vazio: boolean; children: React.ReactElement }) {
  return <section className="min-w-0 border-t py-4"><h3 className="mb-4 text-sm font-semibold">{titulo}</h3><div className="h-64">{vazio ? <p className="flex h-full items-center justify-center text-sm text-muted-foreground">Sem dados no período</p> : <ResponsiveContainer width="100%" height="100%">{children}</ResponsiveContainer>}</div></section>;
}
