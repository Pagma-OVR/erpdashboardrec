import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { cargasService } from "@/services";
import { listarFornecedores } from "@/lib/notas";
import { TIPOS_VEICULO } from "@/lib/cargas";

export const Route = createFileRoute("/_authenticated/cargas/nova")({
  head: () => ({ meta: [{ title: "Registrar chegada — NotaFiscal" }, { name: "description", content: "Registrar chegada de carga." }] }),
  component: NovaCarga,
});

function NovaCarga() {
  const { user } = Route.useRouteContext();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [f, setF] = useState({ fornecedor: "", placa: "", motorista: "", tipo_veiculo: "", transportadora: "", volumes: "", observacoes: "" });
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((p) => ({ ...p, [k]: e.target.value }));
  const { data: fornecedores = [] } = useQuery({ queryKey: ["fornecedores-nomes"], queryFn: listarFornecedores });

  const salvar = useMutation({
    mutationFn: () =>
      cargasService.criar({
        criado_por: user?.id ?? "",
        fornecedor: f.fornecedor.trim(),
        placa: f.placa.trim().toUpperCase() || null,
        motorista: f.motorista.trim() || null,
        tipo_veiculo: f.tipo_veiculo || null,
        transportadora: f.transportadora.trim() || null,
        volumes: f.volumes ? Number(f.volumes) : null,
        observacoes: f.observacoes.trim() || null,
      }),
    onSuccess: (c) => {
      qc.invalidateQueries({ queryKey: ["cargas"] });
      toast.success("Chegada registrada");
      navigate({ to: "/cargas/$id", params: { id: c.id } });
    },
    onError: (e: Error) => toast.error("Não foi possível registrar", { description: e.message }),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!f.fornecedor.trim()) return toast.error("Informe o fornecedor");
    salvar.mutate();
  };

  return (
    <div className="max-w-2xl space-y-6">
      <header>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Registrar chegada</h1>
        <p className="text-sm text-muted-foreground mt-1">O horário de chegada é gravado agora.</p>
      </header>
      <form onSubmit={submit} className="space-y-4 rounded-xl border bg-card p-5">
        <div className="space-y-1.5">
          <Label htmlFor="fornecedor">Fornecedor *</Label>
          <Input id="fornecedor" autoFocus list="lista-fornecedores" value={f.fornecedor} onChange={set("fornecedor")} required />
          <datalist id="lista-fornecedores">{fornecedores.map((n) => <option key={n} value={n} />)}</datalist>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5"><Label htmlFor="placa">Placa</Label><Input id="placa" value={f.placa} onChange={set("placa")} placeholder="ABC1D23" /></div>
          <div className="space-y-1.5"><Label htmlFor="motorista">Motorista</Label><Input id="motorista" value={f.motorista} onChange={set("motorista")} /></div>
          <div className="space-y-1.5">
            <Label htmlFor="tipo">Tipo de veículo</Label>
            <select id="tipo" value={f.tipo_veiculo} onChange={set("tipo_veiculo")} className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm">
              <option value="">Selecione</option>
              {TIPOS_VEICULO.map((t) => <option key={t}>{t}</option>)}
            </select>
          </div>
          <div className="space-y-1.5"><Label htmlFor="transp">Transportadora</Label><Input id="transp" value={f.transportadora} onChange={set("transportadora")} placeholder="Frota própria" /></div>
          <div className="space-y-1.5"><Label htmlFor="volumes">Volumes</Label><Input id="volumes" type="number" min={0} value={f.volumes} onChange={set("volumes")} /></div>
        </div>
        <div className="space-y-1.5"><Label htmlFor="obs">Observações</Label><Textarea id="obs" value={f.observacoes} onChange={set("observacoes")} /></div>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => navigate({ to: "/patio" })}>Cancelar</Button>
          <Button type="submit" disabled={salvar.isPending}>{salvar.isPending ? "Salvando…" : "Registrar chegada"}</Button>
        </div>
      </form>
    </div>
  );
}
