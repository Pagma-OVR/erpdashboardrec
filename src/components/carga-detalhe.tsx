import { Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Link2, Unlink, Plus, Trash2, AlertTriangle, Camera } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cargasService } from "@/services";
import { formatDateTime, formatDate } from "@/lib/notas";
import { CARGA_STATUS_LABEL, CANHOTO_LABEL, TRANSICOES, formatMinutos, temposCarga, type CanhotoStatus, type CargaStatus } from "@/lib/cargas";
import type { Carga } from "@/services/cargas.service";
import { CargaStatusBadge } from "@/components/carga-ui";

const ACAO_LABEL: Partial<Record<CargaStatus, string>> = {
  em_triagem: "Iniciar triagem fiscal",
  em_doca: "Liberar doca",
  em_conferencia: "Iniciar conferência",
  com_divergencia: "Marcar divergência",
  finalizada: "Finalizar e liberar saída",
  cancelada: "Cancelar carga",
};

export function CargaDetalhe({ cargaId, onRemovida }: { cargaId: string; onRemovida: () => void }) {
  const qc = useQueryClient();
  const { data: carga, isLoading } = useQuery({ queryKey: ["cargas", cargaId], queryFn: () => cargasService.obter(cargaId) });
  if (isLoading) return <p className="text-muted-foreground">Carregando…</p>;
  if (!carga) return <p className="text-muted-foreground">Carga não encontrada.</p>;
  return <Detalhe carga={carga} invalidar={() => qc.invalidateQueries({ queryKey: ["cargas"] })} onRemovida={onRemovida} />;
}

function Detalhe({ carga, invalidar, onRemovida }: { carga: Carga; invalidar: () => void; onRemovida: () => void }) {
  const t = temposCarga(carga, new Date().toISOString());
  const [doca, setDoca] = useState(carga.doca ?? "");
  const [conferente, setConferente] = useState(carga.conferente ?? "");
  const [volumes, setVolumes] = useState(carga.volumes?.toString() ?? "");
  useEffect(() => { setDoca(carga.doca ?? ""); setConferente(carga.conferente ?? ""); setVolumes(carga.volumes?.toString() ?? ""); }, [carga]);
  const dados = () => ({ doca: doca || null, conferente: conferente || null, volumes: volumes ? Number(volumes) : null });

  const avancar = useMutation({
    mutationFn: (para: CargaStatus) => cargasService.avancar(carga, para, dados()),
    onSuccess: (c) => { invalidar(); toast.success(CARGA_STATUS_LABEL[c.status]); },
    onError: (e: Error) => toast.error(e.message),
  });
  const salvarDados = useMutation({
    mutationFn: () => cargasService.atualizar(carga.id, dados()),
    onSuccess: () => { invalidar(); toast.success("Dados salvos"); },
    onError: (e: Error) => toast.error(e.message),
  });
  const remover = useMutation({
    mutationFn: () => cargasService.remover(carga.id),
    onSuccess: () => { invalidar(); toast.success("Carga excluída"); onRemovida(); },
    onError: (e: Error) => toast.error(e.message),
  });

  const marcos: [string, string | null][] = [
    ["Chegada", carga.chegada_em],
    ["Início da triagem", carga.triagem_inicio_em],
    ["Doca liberada", carga.liberacao_doca_em],
    ["Início da conferência", carga.conferencia_inicio_em],
    ["Fim da conferência", carga.conferencia_fim_em],
    ["Saída", carga.saida_em],
  ];

  return (
    <div className="space-y-6">
      <header className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-xl font-bold tracking-tight min-w-0 truncate">{carga.fornecedor}</h2>
          <CargaStatusBadge status={carga.status} />
        </div>
        <p className="text-sm text-muted-foreground">
          {[carga.placa, carga.tipo_veiculo, carga.motorista, carga.transportadora].filter(Boolean).join(" · ") || "Sem dados do veículo"}
        </p>
        <div className="flex flex-wrap gap-2">
          {TRANSICOES[carga.status].map((s) => (
            <Button key={s} size="sm" variant={s === "cancelada" ? "outline" : s === "com_divergencia" ? "destructive" : "default"} disabled={avancar.isPending} onClick={() => avancar.mutate(s)}>
              {ACAO_LABEL[s] ?? CARGA_STATUS_LABEL[s]}
            </Button>
          ))}
        </div>
      </header>

      <div className="grid grid-cols-2 gap-3">
        {([["Espera até triagem", t.esperaTriagem], ["Tratativa fiscal", t.tratativaFiscal], ["Conferência", t.conferencia], ["Tempo de pátio", t.patio]] as const).map(([l, v]) => (
          <div key={l} className="rounded-lg border bg-card p-3">
            <p className="text-xs text-muted-foreground">{l}</p>
            <p className="text-lg font-bold tabular-nums">{formatMinutos(v)}</p>
          </div>
        ))}
      </div>

      <NotasDaCarga carga={carga} />
      <PendenciasFornecedor fornecedor={carga.fornecedor} />

      <section className="rounded-xl border bg-card p-4 space-y-4">
        <h3 className="font-semibold">Operação</h3>
        <div className="grid grid-cols-3 gap-3">
          <div className="space-y-1.5"><Label htmlFor="doca">Doca</Label><Input id="doca" value={doca} onChange={(e) => setDoca(e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="vol">Volumes</Label><Input id="vol" type="number" value={volumes} onChange={(e) => setVolumes(e.target.value)} /></div>
          <div className="space-y-1.5"><Label htmlFor="conf">Conferente</Label><Input id="conf" value={conferente} onChange={(e) => setConferente(e.target.value)} /></div>
        </div>
        <Button variant="outline" size="sm" onClick={() => salvarDados.mutate()} disabled={salvarDados.isPending}>Salvar dados</Button>
        <ol className="space-y-2 border-t pt-4">
          {marcos.map(([l, v]) => (
            <li key={l} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 text-sm">
              <span className={v ? "" : "text-muted-foreground"}>{l}</span>
              <span className="tabular-nums text-muted-foreground">{v ? formatDateTime(v) : "—"}</span>
            </li>
          ))}
        </ol>
        {carga.observacoes && <p className="text-sm border-t pt-3 text-muted-foreground">{carga.observacoes}</p>}
        <Button variant="ghost" size="sm" className="text-destructive" onClick={() => confirm("Excluir esta carga?") && remover.mutate()}>
          <Trash2 className="h-4 w-4 mr-1" /> Excluir carga
        </Button>
      </section>
    </div>
  );
}

function NotasDaCarga({ carga }: { carga: Carga }) {
  const qc = useQueryClient();
  const [busca, setBusca] = useState("");
  const [abrir, setAbrir] = useState(false);
  const { data: notas = [] } = useQuery({ queryKey: ["cargas", carga.id, "notas"], queryFn: () => cargasService.notasDaCarga(carga.id) });
  const { data: livres = [] } = useQuery({
    queryKey: ["cargas", "notas-livres", busca || carga.fornecedor],
    queryFn: () => cargasService.notasSemCarga(busca || carga.fornecedor),
    enabled: abrir,
  });
  const inv = () => qc.invalidateQueries({ queryKey: ["cargas"] });
  const vincular = useMutation({ mutationFn: (p: { id: string; carga: string | null }) => cargasService.vincularNota(p.id, p.carga), onSuccess: inv, onError: (e: Error) => toast.error(e.message) });
  const canhoto = useMutation({ mutationFn: (p: { id: string; s: CanhotoStatus }) => cargasService.atualizarCanhoto(p.id, p.s), onSuccess: inv, onError: (e: Error) => toast.error(e.message) });
  const total = notas.reduce((s, n) => s + (n.valor_nota ?? 0), 0);

  return (
    <section className="rounded-xl border bg-card p-4 space-y-4">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
        <div className="min-w-0">
          <h3 className="font-semibold">Notas de devolução ({notas.length})</h3>
          <p className="text-xs text-muted-foreground">Total {total.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</p>
        </div>
        <Button size="sm" variant="outline" className="shrink-0" onClick={() => setAbrir(true)}><Link2 className="h-4 w-4 mr-1" /> Vincular</Button>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" asChild><Link to="/notas/nova"><Plus className="h-4 w-4 mr-1" /> Gerar nota de devolução</Link></Button>
        <Button size="sm" variant="outline" asChild><Link to="/notas/lote"><Camera className="h-4 w-4 mr-1" /> Por foto</Link></Button>
      </div>
      {notas.length === 0 && <p className="text-sm text-muted-foreground">Nenhuma nota vinculada.</p>}
      <ul className="divide-y">
        {notas.map((n) => (
          <li key={n.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 py-2">
            <Link to="/notas/$id" params={{ id: n.id }} className="min-w-0 truncate text-sm font-medium hover:underline">
              NF {n.numero_nota ?? "s/n"} · {formatDate(n.data_emissao)}
            </Link>
            <div className="flex items-center gap-1 shrink-0">
              <select
                aria-label="Status do canhoto"
                value={n.canhoto_status}
                onChange={(e) => canhoto.mutate({ id: n.id, s: e.target.value as CanhotoStatus })}
                className="h-8 rounded-md border border-input bg-background px-2 text-xs"
              >
                {(Object.keys(CANHOTO_LABEL) as CanhotoStatus[]).map((s) => <option key={s} value={s}>Canhoto: {CANHOTO_LABEL[s]}</option>)}
              </select>
              <Button size="icon" variant="ghost" aria-label="Desvincular nota" onClick={() => vincular.mutate({ id: n.id, carga: null })}><Unlink className="h-4 w-4" /></Button>
            </div>
          </li>
        ))}
      </ul>
      {carga.status === "finalizada" && notas.some((n) => n.canhoto_status === "pendente") && (
        <p className="flex items-center gap-2 rounded-md bg-chart-4/15 p-2 text-sm text-chart-4"><AlertTriangle className="h-4 w-4" /> Carga finalizada com canhoto pendente.</p>
      )}
      <Dialog open={abrir} onOpenChange={setAbrir}>
        <DialogContent>
          <DialogHeader><DialogTitle>Vincular notas à carga</DialogTitle></DialogHeader>
          <Input autoFocus placeholder="Buscar por número ou fornecedor" value={busca} onChange={(e) => setBusca(e.target.value)} />
          <ul className="max-h-80 overflow-y-auto divide-y">
            {livres.length === 0 && <li className="py-3 text-sm text-muted-foreground">Nenhuma nota sem carga encontrada.</li>}
            {livres.map((n) => (
              <li key={n.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 py-2">
                <span className="min-w-0 truncate text-sm">NF {n.numero_nota ?? "s/n"} · {n.fornecedor}</span>
                <Button size="sm" onClick={() => vincular.mutate({ id: n.id, carga: carga.id })}>Vincular</Button>
              </li>
            ))}
          </ul>
          <DialogFooter><Button variant="outline" asChild><Link to="/notas/nova">Cadastrar nova nota</Link></Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}

function PendenciasFornecedor({ fornecedor }: { fornecedor: string }) {
  const { data = [] } = useQuery({ queryKey: ["pendencias-fornecedor", fornecedor], queryFn: () => cargasService.pendenciasDoFornecedor(fornecedor) });
  if (data.length === 0) return null;
  return (
    <section className="rounded-xl border border-chart-4/40 bg-chart-4/5 p-4 space-y-2">
      <h3 className="font-semibold">Pendências Consinco deste fornecedor ({data.length})</h3>
      <p className="text-sm text-muted-foreground">{data.slice(0, 10).map((p) => `NF ${p.numero_nota ?? "?"}`).join(", ")}</p>
      <Link to="/notas/pendencias" className="text-sm underline">Ver pendências</Link>
    </section>
  );
}
