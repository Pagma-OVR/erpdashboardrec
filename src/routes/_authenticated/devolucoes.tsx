import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cargasService, devolucoesService } from "@/services";
import { formatDateTime } from "@/lib/notas";
import { MOTIVO_LABEL } from "@/lib/cargas";

export const Route = createFileRoute("/_authenticated/devolucoes")({
  head: () => ({ meta: [{ title: "Devoluções — NotaFiscal" }, { name: "description", content: "Recusas registradas no recebimento." }] }),
  component: Devolucoes,
});

function Devolucoes() {
  const { data, isLoading } = useQuery({
    queryKey: ["devolucoes", "todas"],
    queryFn: async () => {
      const devs = await devolucoesService.listar();
      const [itens, cargas] = await Promise.all([devolucoesService.itens(devs.map((d) => d.id)), cargasService.listar()]);
      return { devs, itens, cargas: new Map(cargas.map((c) => [c.id, c])) };
    },
  });
  const devs = data?.devs ?? [];
  const total = devs.reduce((s, d) => s + (d.valor ?? 0), 0);
  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Devoluções no ato</h1>
        <p className="text-sm text-muted-foreground mt-1">{devs.length} recusas · {total.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })} recusados</p>
      </header>
      <div className="rounded-xl border bg-card overflow-x-auto">
        <Table>
          <TableHeader><TableRow><TableHead>Data</TableHead><TableHead>Fornecedor</TableHead><TableHead>Tipo</TableHead><TableHead>Motivo</TableHead><TableHead>Itens</TableHead><TableHead className="text-right">Valor</TableHead></TableRow></TableHeader>
          <TableBody>
            {isLoading && <TableRow><TableCell colSpan={6} className="text-muted-foreground">Carregando…</TableCell></TableRow>}
            {!isLoading && devs.length === 0 && <TableRow><TableCell colSpan={6} className="text-muted-foreground">Nenhuma recusa registrada. Registre recusas no detalhe de cada carga.</TableCell></TableRow>}
            {devs.map((d) => {
              const c = data?.cargas.get(d.carga_id);
              const its = (data?.itens ?? []).filter((i) => i.devolucao_id === d.id);
              return (
                <TableRow key={d.id}>
                  <TableCell className="whitespace-nowrap">{formatDateTime(d.created_at)}</TableCell>
                  <TableCell><Link to="/cargas/$id" params={{ id: d.carga_id }} className="font-medium hover:underline">{c?.fornecedor ?? "—"}</Link></TableCell>
                  <TableCell>{d.tipo === "total" ? "Total" : "Parcial"}</TableCell>
                  <TableCell>{MOTIVO_LABEL[d.motivo]}</TableCell>
                  <TableCell className="max-w-xs truncate">{its.map((i) => `${i.quantidade}× ${i.descricao}`).join(", ") || "—"}</TableCell>
                  <TableCell className="text-right tabular-nums">{d.valor ? d.valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }) : "—"}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
