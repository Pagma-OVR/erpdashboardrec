import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Plus, Truck, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cargasService } from "@/services";
import { temposCarga, type CargaStatus } from "@/lib/cargas";
import { TempoPatio } from "@/components/carga-ui";

export const Route = createFileRoute("/_authenticated/patio")({
  head: () => ({ meta: [{ title: "Pátio — NotaFiscal" }, { name: "description", content: "Cargas no pátio por etapa." }] }),
  component: Patio,
});

const COLUNAS: { titulo: string; status: CargaStatus[] }[] = [
  { titulo: "Aguardando triagem", status: ["aguardando_triagem"] },
  { titulo: "Em triagem fiscal", status: ["em_triagem"] },
  { titulo: "Em doca / conferência", status: ["em_doca", "em_conferencia"] },
  { titulo: "Com divergência", status: ["com_divergencia"] },
  { titulo: "Finalizadas hoje", status: ["finalizada"] },
];

function Patio() {
  const [agora, setAgora] = useState(() => new Date().toISOString());
  useEffect(() => {
    const t = setInterval(() => setAgora(new Date().toISOString()), 60000);
    return () => clearInterval(t);
  }, []);
  const inicioHoje = new Date();
  inicioHoje.setHours(0, 0, 0, 0);

  const { data: cargas = [], isLoading } = useQuery({
    queryKey: ["cargas", "patio"],
    queryFn: async () => {
      const [abertas, hoje] = await Promise.all([
        cargasService.listar({ abertas: true }),
        cargasService.listar({ desde: inicioHoje.toISOString() }),
      ]);
      const m = new Map(abertas.map((c) => [c.id, c]));
      for (const c of hoje) if (c.status === "finalizada") m.set(c.id, c);
      return [...m.values()];
    },
    refetchInterval: 30000,
  });
  const { data: notas = [] } = useQuery({
    queryKey: ["cargas", "patio", "notas", cargas.map((c) => c.id).join(",")],
    queryFn: () => cargasService.notasPorCargas(cargas.map((c) => c.id)),
    enabled: cargas.length > 0,
  });
  const notasPorCarga = new Map<string, number>();
  for (const n of notas) if (n.carga_id) notasPorCarga.set(n.carga_id, (notasPorCarga.get(n.carga_id) ?? 0) + 1);

  return (
    <div className="space-y-6">
      <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 sm:flex sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight truncate">Pátio</h1>
          <p className="text-sm text-muted-foreground mt-1">Cargas em andamento, atualizado automaticamente</p>
        </div>
        <Button asChild size="lg" className="shrink-0">
          <Link to="/cargas/nova"><Plus className="h-4 w-4 mr-1.5" /> Registrar chegada</Link>
        </Button>
      </header>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
        {COLUNAS.map((col) => {
          const lista = cargas
            .filter((c) => col.status.includes(c.status))
            .sort((a, b) => a.chegada_em.localeCompare(b.chegada_em));
          return (
            <section key={col.titulo} className="rounded-xl border bg-muted/30 p-3 space-y-3 min-h-40">
              <h2 className="flex items-center justify-between text-sm font-semibold">
                <span className="truncate">{col.titulo}</span>
                <span className="rounded-full bg-background px-2 text-xs tabular-nums">{lista.length}</span>
              </h2>
              {isLoading && <p className="text-xs text-muted-foreground">Carregando…</p>}
              {!isLoading && lista.length === 0 && <p className="text-xs text-muted-foreground">Nenhuma carga</p>}
              {lista.map((c) => {
                const t = temposCarga(c, agora);
                return (
                  <Link
                    key={c.id}
                    to="/cargas/$id"
                    params={{ id: c.id }}
                    className="block rounded-lg border bg-card p-3 shadow-xs transition-colors hover:border-primary"
                  >
                    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
                      <p className="font-semibold text-sm truncate">{c.fornecedor}</p>
                      <TempoPatio minutos={t.patio} />
                    </div>
                    <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      <span className="inline-flex items-center gap-1"><Truck className="h-3 w-3" />{c.placa || "sem placa"}</span>
                      <span className="inline-flex items-center gap-1"><FileText className="h-3 w-3" />{notasPorCarga.get(c.id) ?? 0} NF</span>
                      {c.doca && <span>Doca {c.doca}</span>}
                    </div>
                  </Link>
                );
              })}
            </section>
          );
        })}
      </div>
    </div>
  );
}
