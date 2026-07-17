import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Boxes,
  Plus,
  Loader2,
  Search,
  Package,
  Truck,
  Recycle,
  Store,
  User,
  ArrowRight,
  Hammer,
  CheckCircle2,
  RotateCcw,
} from "lucide-react";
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
  listar,
  PALETE_STATUS_LABEL,
  PALETE_STATUS_ORDER,
  statusBadgeClasses,
  type PaleteStatus,
  type PaleteComTotais,
} from "@/services/paletes.service";
import { formatDate } from "@/services/format";
import { normalizeSearch } from "@/lib/notas";

export const Route = createFileRoute("/_authenticated/paletes/")({
  head: () => ({
    meta: [
      { title: "Troca e Avaria — Paletes" },
      { name: "description", content: "Gestão de paletes de troca e avaria do CD." },
    ],
  }),
  component: PaletesPage,
});

function PaletesPage() {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"todos" | PaleteStatus>("todos");

  const { data: paletes = [], isLoading } = useQuery<PaleteComTotais[]>({
    queryKey: ["paletes"],
    queryFn: listar,
  });

  const stats = useMemo(() => {
    const emMontagem = paletes.filter((p) => p.status === "em_montagem");
    const expedidos = paletes.filter((p) => p.status === "expedido");
    const aguardando = paletes.filter(
      (p) => p.status === "aguardando_devolucao_fornecedor",
    );
    const abertos = paletes.filter(
      (p) => p.status === "em_montagem" || p.status === "expedido",
    );
    return {
      emMontagem: emMontagem.length,
      expedidos: expedidos.length,
      aguardando: aguardando.length,
      produtosAbertos: abertos.reduce((s, p) => s + p.totalProdutos, 0),
      unidadesDistribuicao: abertos.reduce((s, p) => s + p.totalDistribuicao, 0),
      unidadesDescarte: abertos.reduce((s, p) => s + p.totalDescarte, 0),
    };
  }, [paletes]);

  const filtered = useMemo(() => {
    const q = normalizeSearch(search);
    return paletes.filter((p) => {
      if (statusFilter !== "todos" && p.status !== statusFilter) return false;
      if (!q) return true;
      const hay = [p.codigo, p.responsavel, p.loja_destino, ...(p.notas_fiscais ?? [])]
        .map(normalizeSearch)
        .join(" ");
      return hay.includes(q);
    });
  }, [paletes, search, statusFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2">
            <Boxes className="h-7 w-7 text-primary" /> Troca e Avaria — Paletes
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Monte, expeça e acompanhe cada palete de troca e avaria do CD.
          </p>
        </div>
        <Button asChild size="lg">
          <Link to="/paletes/novo">
            <Plus className="h-4 w-4 mr-2" /> Novo palete
          </Link>
        </Button>
      </div>

      {/* KPIs */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <KpiCard label="Em montagem" value={stats.emMontagem} icon={Hammer} tone="warn" />
        <KpiCard label="Expedidos" value={stats.expedidos} icon={CheckCircle2} tone="ok" />
        <KpiCard
          label="Aguard. devolução"
          value={stats.aguardando}
          icon={RotateCcw}
          tone="info"
        />
        <KpiCard label="Produtos em aberto" value={stats.produtosAbertos} icon={Package} />
        <KpiCard
          label="Un. distribuição"
          value={stats.unidadesDistribuicao}
          icon={Truck}
          tone="ok"
        />
        <KpiCard
          label="Un. descarte"
          value={stats.unidadesDescarte}
          icon={Recycle}
          tone="danger"
        />
      </div>

      {/* Filtros */}
      <div className="rounded-xl border bg-card p-4 shadow-sm">
        <div className="grid gap-3 md:grid-cols-4">
          <div className="relative md:col-span-2">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar código, responsável, loja, NF…"
              className="pl-9"
            />
          </div>
          <Select
            value={statusFilter}
            onValueChange={(v) => setStatusFilter(v as typeof statusFilter)}
          >
            <SelectTrigger>
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos os status</SelectItem>
              {PALETE_STATUS_ORDER.map((s) => (
                <SelectItem key={s} value={s}>
                  {PALETE_STATUS_LABEL[s]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Lista de paletes */}
      {isLoading ? (
        <div className="py-16 flex justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border bg-card p-12 text-center">
          <Boxes className="h-10 w-10 mx-auto text-muted-foreground opacity-40 mb-3" />
          <p className="text-sm text-muted-foreground">
            Nenhum palete encontrado. Clique em <strong>Novo palete</strong> para iniciar.
          </p>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((p) => (
            <PaleteCard key={p.id} palete={p} />
          ))}
        </div>
      )}
    </div>
  );
}

function KpiCard({
  label,
  value,
  icon: Icon,
  tone = "default",
}: {
  label: string;
  value: number;
  icon: React.ComponentType<{ className?: string }>;
  tone?: "default" | "ok" | "warn" | "info" | "danger";
}) {
  const toneCls =
    tone === "ok"
      ? "text-emerald-600"
      : tone === "warn"
        ? "text-amber-600"
        : tone === "info"
          ? "text-sky-600"
          : tone === "danger"
            ? "text-destructive"
            : "text-primary";
  return (
    <div className="rounded-xl border bg-card p-4 shadow-sm">
      <div className="flex items-center justify-between">
        <span className="text-xs uppercase tracking-wide text-muted-foreground">{label}</span>
        <Icon className={`h-4 w-4 ${toneCls}`} />
      </div>
      <div className={`text-2xl font-bold mt-1 tabular-nums ${toneCls}`}>{value}</div>
    </div>
  );
}

function PaleteCard({ palete: p }: { palete: PaleteComTotais }) {
  return (
    <Link
      to="/paletes/$id"
      params={{ id: p.id }}
      className="group rounded-xl border bg-card p-4 shadow-sm hover:border-primary hover:shadow-md transition-all block"
    >
      <div className="flex items-start justify-between gap-2 mb-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <div className="text-base font-bold tabular-nums truncate">{p.codigo}</div>
            {p.loja_destino && (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded bg-primary/10 text-primary border border-primary/20 max-w-full truncate">
                <Store className="h-3 w-3 shrink-0" />
                <span className="truncate">{p.loja_destino}</span>
              </span>
            )}
          </div>
          <div className="text-xs text-muted-foreground mt-0.5">{formatDate(p.created_at)}</div>
        </div>
        <span
          className={`text-[10px] font-medium px-2 py-0.5 rounded shrink-0 ${statusBadgeClasses(p.status)}`}
        >
          {PALETE_STATUS_LABEL[p.status]}
        </span>
      </div>

      <div className="space-y-1.5 text-xs text-muted-foreground min-h-[3rem]">
        {p.responsavel && (
          <div className="flex items-center gap-1.5">
            <User className="h-3.5 w-3.5" />
            <span className="truncate">{p.responsavel}</span>
          </div>
        )}
        {p.notas_faturamento && p.notas_faturamento.length > 0 ? (
          <div className="flex flex-wrap gap-1">
            {p.notas_faturamento.map((n, i) => (
              <span
                key={i}
                className="inline-flex items-center gap-1 rounded border border-border bg-muted/50 px-1.5 py-0.5 text-[10px]"
              >
                <span className="font-semibold text-foreground">NF {n.nf}</span>
                <span className="text-primary font-medium">→ {n.loja}</span>
              </span>
            ))}
          </div>
        ) : (
          p.notas_fiscais &&
          p.notas_fiscais.length > 0 && (
            <div className="truncate">NF: {p.notas_fiscais.join(", ")}</div>
          )
        )}
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2 border-t pt-3">
        <Metric label="Produtos" value={p.totalProdutos} icon={Package} />
        <Metric label="Distrib." value={p.totalDistribuicao} icon={Truck} tone="ok" />
        <Metric label="Descarte" value={p.totalDescarte} icon={Recycle} tone="danger" />
      </div>

      <div className="mt-3 flex items-center justify-end text-xs text-primary opacity-0 group-hover:opacity-100 transition">
        Abrir palete <ArrowRight className="h-3 w-3 ml-1" />
      </div>
    </Link>
  );
}

function Metric({
  label,
  value,
  icon: Icon,
  tone,
}: {
  label: string;
  value: number;
  icon: React.ComponentType<{ className?: string }>;
  tone?: "ok" | "danger";
}) {
  const cls =
    tone === "ok" ? "text-emerald-600" : tone === "danger" ? "text-destructive" : "text-foreground";
  return (
    <div className="text-center">
      <div className="text-[10px] uppercase tracking-wide text-muted-foreground flex items-center justify-center gap-1">
        <Icon className="h-3 w-3" />
        {label}
      </div>
      <div className={`text-lg font-bold tabular-nums leading-tight ${cls}`}>{value}</div>
    </div>
  );
}
