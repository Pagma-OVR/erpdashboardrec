import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cargasService } from "@/services";
import { normalizeSearch, formatDateTime } from "@/lib/notas";
import { temposCarga, formatMinutos } from "@/lib/cargas";
import { CargaStatusBadge } from "@/components/carga-ui";

export const Route = createFileRoute("/_authenticated/cargas/")({
  head: () => ({ meta: [{ title: "Cargas — NotaFiscal" }, { name: "description", content: "Histórico de cargas recebidas." }] }),
  component: Cargas,
});

function Cargas() {
  const [busca, setBusca] = useState("");
  const { data = [], isLoading } = useQuery({ queryKey: ["cargas", "todas"], queryFn: () => cargasService.listar() });
  const agora = new Date().toISOString();
  const t = normalizeSearch(busca);
  const lista = data.filter((c) => !t || normalizeSearch(`${c.fornecedor} ${c.placa ?? ""} ${c.motorista ?? ""} ${c.transportadora ?? ""}`).includes(t));

  return (
    <div className="space-y-6">
      <header className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4 sm:flex sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight truncate">Cargas</h1>
          <p className="text-sm text-muted-foreground mt-1">{data.length} cargas registradas</p>
        </div>
        <Button asChild className="shrink-0"><Link to="/cargas/nova"><Plus className="h-4 w-4 mr-1.5" /> Registrar chegada</Link></Button>
      </header>
      <Input placeholder="Buscar por fornecedor, placa, motorista…" value={busca} onChange={(e) => setBusca(e.target.value)} className="max-w-md" />
      <div className="rounded-xl border bg-card overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Chegada</TableHead><TableHead>Fornecedor</TableHead><TableHead>Placa</TableHead>
              <TableHead>Etapa</TableHead><TableHead>Tratativa fiscal</TableHead><TableHead>Conferência</TableHead><TableHead>Pátio</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading && <TableRow><TableCell colSpan={7} className="text-muted-foreground">Carregando…</TableCell></TableRow>}
            {!isLoading && lista.length === 0 && <TableRow><TableCell colSpan={7} className="text-muted-foreground">Nenhuma carga encontrada.</TableCell></TableRow>}
            {lista.map((c) => {
              const tp = temposCarga(c, agora);
              return (
                <TableRow key={c.id}>
                  <TableCell className="whitespace-nowrap">{formatDateTime(c.chegada_em)}</TableCell>
                  <TableCell><Link to="/cargas/$id" params={{ id: c.id }} className="font-medium hover:underline">{c.fornecedor}</Link></TableCell>
                  <TableCell>{c.placa ?? "—"}</TableCell>
                  <TableCell><CargaStatusBadge status={c.status} /></TableCell>
                  <TableCell>{formatMinutos(tp.tratativaFiscal)}</TableCell>
                  <TableCell>{formatMinutos(tp.conferencia)}</TableCell>
                  <TableCell>{formatMinutos(tp.patio)}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
