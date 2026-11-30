import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ArrowLeft, Link2, Unlink, Plus, Trash2, AlertTriangle, Camera, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cargasService, devolucoesService } from "@/services";
import { buscarProdutos } from "@/services/catalogo.service";
import { formatDateTime, formatDate } from "@/lib/notas";
import {
  CARGA_STATUS_LABEL, CANHOTO_LABEL, MOTIVO_LABEL, TRANSICOES, exigeFoto, formatMinutos, temposCarga,
  type CanhotoStatus, type CargaStatus, type DevolucaoMotivo,
} from "@/lib/cargas";
import type { Carga } from "@/services/cargas.service";
import type { ItemNovo } from "@/services/devolucoes.service";
import { CargaStatusBadge } from "@/components/carga-ui";

export const Route = createFileRoute("/_authenticated/cargas/$id")({
  head: () => ({ meta: [{ title: "Carga — NotaFiscal" }, { name: "description", content: "Detalhe da carga." }] }),
  component: CargaDetalhe,
});

const ACAO_LABEL: Partial<Record<CargaStatus, string>> = {
  em_triagem: "Iniciar triagem fiscal",
  em_doca: "Liberar doca",
  em_conferencia: "Iniciar conferência",
  com_divergencia: "Marcar divergência",
  finalizada: "Finalizar e liberar saída",
  cancelada: "Cancelar carga",
};

function CargaDetalhe() {
  const { id } = Route.useParams();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { data: carga, isLoading } = useQuery({ queryKey: ["cargas", id], queryFn: () => cargasService.obter(id) });
  const invalidar = () => qc.invalidateQueries({ queryKey: ["cargas"] });

  if (isLoading) return <p className="text-muted-foreground">Carregando…</p>;
  if (!carga) return <p>Carga não encontrada. <Link to="/patio" className="underline">Voltar ao pátio</Link></p>;
  return <Detalhe carga={carga} invalidar={invalidar} onRemovida={() => navigate({ to: "/patio" })} />;
}

function Detalhe({ carga, invalidar, onRemovida }: { carga: Carga; invalidar: () => void; onRemovida: () => void }) {
  const agora = new Date().toISOString();
  const t = temposCarga(carga, agora);
  const [doca, setDoca] = useState(carga.doca ?? "");
  const [conferente, setConferente] = useState(carga.conferente ?? "");
  const [volumes, setVolumes] = useState(carga.volumes?.toString() ?? "");
  useEffect(() => { setDoca(carga.doca ?? ""); setConferente(carga.conferente ?? ""); setVolumes(carga.volumes?.toString() ?? ""); }, [carga]);

  const avancar = useMutation({
    mutationFn: (para: CargaStatus) =>
      cargasService.avancar(carga, para, { doca: doca || null, conferente: conferente || null, volumes: volumes ? Number(volumes) : null }),
    onSuccess: (c) => { invalidar(); toast.success(CARGA_STATUS_LABEL[c.status]); },
    onError: (e: Error) => toast.error(e.message),
  });
  const salvarDados = useMutation({
    mutationFn: () => cargasService.atualizar(carga.id, { doca: doca || null, conferente: conferente || null, volumes: volumes ? Number(volumes) : null }),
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
      <Link to="/patio" className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4 mr-1" /> Pátio</Link>
      <header className="space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight min-w-0 truncate">{carga.fornecedor}</h1>
          <CargaStatusBadge status={carga.status} />
        </div>
        <p className="text-sm text-muted-foreground">
          {[carga.placa, carga.tipo_veiculo, carga.motorista, carga.transportadora].filter(Boolean).join(" · ") || "Sem dados do veículo"}
        </p>
        <div className="flex flex-wrap gap-2">
          {TRANSICOES[carga.status].map((s) => (
            <Button key={s} variant={s === "cancelada" ? "outline" : s === "com_divergencia" ? "destructive" : "default"} disabled={avancar.isPending} onClick={() => avancar.mutate(s)}>
              {ACAO_LABEL[s] ?? CARGA_STATUS_LABEL[s]}
            </Button>
          ))}
        </div>
      </header>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[["Espera até triagem", t.esperaTriagem], ["Tratativa fiscal", t.tratativaFiscal], ["Conferência", t.conferencia], ["Tempo de pátio", t.patio]].map(([l, v]) => (
          <div key={l as string} className="rounded-xl border bg-card p-4">
            <p className="text-xs text-muted-foreground">{l}</p>
            <p className="text-2xl font-bold tabular-nums">{formatMinutos(v as number | null)}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="rounded-xl border bg-card p-5 space-y-4">
          <h2 className="font-semibold">Operação</h2>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5"><Label htmlFor="doca">Doca</Label><Input id="doca" value={doca} onChange={(e) => setDoca(e.target.value)} /></div>
            <div className="space-y-1.5"><Label htmlFor="vol">Volumes</Label><Input id="vol" type="number" value={volumes} onChange={(e) => setVolumes(e.target.value)} /></div>
          </div>
          <div className="space-y-1.5"><Label htmlFor="conf">Conferente</Label><Input id="conf" value={conferente} onChange={(e) => setConferente(e.target.value)} /></div>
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

        <div className="lg:col-span-2 space-y-6">
          <NotasDaCarga carga={carga} />
          <Devolucoes carga={carga} />
          <PendenciasFornecedor fornecedor={carga.fornecedor} />
        </div>
      </div>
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
    <section className="rounded-xl border bg-card p-5 space-y-4">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
        <div className="min-w-0">
          <h2 className="font-semibold">Notas fiscais ({notas.length})</h2>
          <p className="text-xs text-muted-foreground">Total {total.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</p>
        </div>
        <div className="flex gap-2 shrink-0">
          <Button size="sm" variant="outline" onClick={() => setAbrir(true)}><Link2 className="h-4 w-4 mr-1" /> Vincular</Button>
          <Button size="sm" variant="outline" asChild><Link to="/notas/lote"><Camera className="h-4 w-4 mr-1" /> Por foto</Link></Button>
        </div>
      </div>
      {notas.length === 0 && <p className="text-sm text-muted-foreground">Nenhuma nota vinculada.</p>}
      <ul className="divide-y">
        {notas.map((n) => (
          <li key={n.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 py-2 sm:flex">
            <Link to="/notas/$id" params={{ id: n.id }} className="min-w-0 flex-1 truncate text-sm font-medium hover:underline">
              NF {n.numero_nota ?? "s/n"} · {formatDate(n.data_emissao)}
            </Link>
            <div className="flex items-center gap-2 shrink-0">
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

function Devolucoes({ carga }: { carga: Carga }) {
  const qc = useQueryClient();
  const [abrir, setAbrir] = useState(false);
  const { data: devs = [] } = useQuery({ queryKey: ["cargas", carga.id, "devolucoes"], queryFn: () => devolucoesService.listar({ cargaId: carga.id }) });
  const { data: itens = [] } = useQuery({ queryKey: ["cargas", carga.id, "dev-itens", devs.map((d) => d.id).join()], queryFn: () => devolucoesService.itens(devs.map((d) => d.id)) });
  const remover = useMutation({ mutationFn: devolucoesService.remover, onSuccess: () => qc.invalidateQueries({ queryKey: ["cargas"] }) });

  return (
    <section className="rounded-xl border bg-card p-5 space-y-4">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
        <h2 className="font-semibold min-w-0">Devoluções no ato ({devs.length})</h2>
        <Button size="sm" variant="destructive" className="shrink-0" onClick={() => setAbrir(true)}><Plus className="h-4 w-4 mr-1" /> Registrar recusa</Button>
      </div>
      {devs.length === 0 && <p className="text-sm text-muted-foreground">Nenhuma recusa registrada.</p>}
      <ul className="divide-y">
        {devs.map((d) => {
          const its = itens.filter((i) => i.devolucao_id === d.id);
          return (
            <li key={d.id} className="py-2 grid grid-cols-[minmax(0,1fr)_auto] gap-2">
              <div className="min-w-0">
                <p className="text-sm font-medium">{d.tipo === "total" ? "Recusa total" : "Recusa parcial"} · {MOTIVO_LABEL[d.motivo]}</p>
                <p className="text-xs text-muted-foreground truncate">
                  {its.map((i) => `${i.quantidade}× ${i.descricao}`).join(", ") || "Sem itens"}{d.valor ? ` · ${d.valor.toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}` : ""}
                </p>
              </div>
              <Button size="icon" variant="ghost" aria-label="Excluir recusa" onClick={() => confirm("Excluir esta recusa?") && remover.mutate(d.id)}><Trash2 className="h-4 w-4" /></Button>
            </li>
          );
        })}
      </ul>
      {abrir && <NovaDevolucao carga={carga} onClose={() => setAbrir(false)} />}
    </section>
  );
}

function NovaDevolucao({ carga, onClose }: { carga: Carga; onClose: () => void }) {
  const { user } = Route.useRouteContext();
  const qc = useQueryClient();
  const [tipo, setTipo] = useState<"total" | "parcial">("parcial");
  const [motivo, setMotivo] = useState<DevolucaoMotivo>("avaria_transporte");
  const [notaId, setNotaId] = useState("");
  const [valor, setValor] = useState("");
  const [obs, setObs] = useState("");
  const [bip, setBip] = useState("");
  const [itens, setItens] = useState<ItemNovo[]>([]);
  const [arquivos, setArquivos] = useState<File[]>([]);
  const { data: notas = [] } = useQuery({ queryKey: ["cargas", carga.id, "notas"], queryFn: () => cargasService.notasDaCarga(carga.id) });
  const { data: sugestoes = [] } = useQuery({ queryKey: ["catalogo-busca", bip], queryFn: () => buscarProdutos(bip, 8), enabled: bip.trim().length >= 2 });

  const addItem = (i: ItemNovo) => {
    setItens((p) => {
      const ex = p.findIndex((x) => (i.produto_id && x.produto_id === i.produto_id) || (!i.produto_id && x.descricao === i.descricao));
      if (ex >= 0) return p.map((x, k) => (k === ex ? { ...x, quantidade: x.quantidade + 1 } : x));
      return [...p, i];
    });
    setBip("");
  };
  const onBip = () => {
    const p = sugestoes[0];
    if (p) addItem({ produto_id: p.id, sku: p.sku, ean: p.ean, descricao: p.descricao, quantidade: 1 });
    else if (bip.trim()) addItem({ produto_id: null, sku: null, ean: bip.trim(), descricao: bip.trim(), quantidade: 1 });
  };

  const salvar = useMutation({
    mutationFn: () =>
      devolucoesService.registrar({
        userId: user?.id ?? "", cargaId: carga.id, notaId: notaId || null, tipo, motivo, motivoTexto: MOTIVO_LABEL[motivo] + (obs ? ` — ${obs}` : ""),
        valor: valor ? Number(valor.replace(",", ".")) : null, observacoes: obs || null, itens, arquivos,
      }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["cargas"] }); qc.invalidateQueries({ queryKey: ["devolucoes"] }); toast.success("Recusa registrada"); onClose(); },
    onError: (e: Error) => toast.error("Não foi possível registrar", { description: e.message }),
  });
  const submit = () => {
    if (exigeFoto(motivo) && arquivos.length === 0) return toast.error("Este motivo exige foto de evidência");
    if (tipo === "parcial" && itens.length === 0) return toast.error("Adicione ao menos um item recusado");
    salvar.mutate();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>Registrar recusa</DialogTitle></DialogHeader>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2">
            {(["parcial", "total"] as const).map((t) => (
              <Button key={t} type="button" variant={tipo === t ? "default" : "outline"} onClick={() => setTipo(t)}>{t === "total" ? "Total" : "Parcial"}</Button>
            ))}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="motivo">Motivo</Label>
            <select id="motivo" value={motivo} onChange={(e) => setMotivo(e.target.value as DevolucaoMotivo)} className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm">
              {(Object.keys(MOTIVO_LABEL) as DevolucaoMotivo[]).map((m) => <option key={m} value={m}>{MOTIVO_LABEL[m]}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="nota">Nota fiscal</Label>
              <select id="nota" value={notaId} onChange={(e) => setNotaId(e.target.value)} className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm">
                <option value="">Sem nota</option>
                {notas.map((n) => <option key={n.id} value={n.id}>NF {n.numero_nota ?? "s/n"}</option>)}
              </select>
            </div>
            <div className="space-y-1.5"><Label htmlFor="valor">Valor recusado (R$)</Label><Input id="valor" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} /></div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="bip">Bipar produto (EAN, DUN, SKU ou descrição)</Label>
            <Input id="bip" autoFocus value={bip} onChange={(e) => setBip(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); onBip(); } }} />
            {sugestoes.length > 0 && bip && (
              <ul className="rounded-md border divide-y max-h-40 overflow-y-auto">
                {sugestoes.map((p) => (
                  <li key={p.id}><button type="button" className="w-full text-left px-3 py-1.5 text-sm hover:bg-muted" onClick={() => addItem({ produto_id: p.id, sku: p.sku, ean: p.ean, descricao: p.descricao, quantidade: 1 })}>{p.sku ? `${p.sku} · ` : ""}{p.descricao}</button></li>
                ))}
              </ul>
            )}
            {itens.length > 0 && (
              <ul className="space-y-1">
                {itens.map((i, k) => (
                  <li key={k} className="grid grid-cols-[minmax(0,1fr)_5rem_auto] items-center gap-2">
                    <span className="min-w-0 truncate text-sm">{i.descricao}</span>
                    <Input type="number" min={0} aria-label="Quantidade" value={i.quantidade} onChange={(e) => setItens((p) => p.map((x, j) => (j === k ? { ...x, quantidade: Number(e.target.value) } : x)))} />
                    <Button size="icon" variant="ghost" aria-label="Remover item" onClick={() => setItens((p) => p.filter((_, j) => j !== k))}><X className="h-4 w-4" /></Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="fotos">Fotos de evidência{exigeFoto(motivo) ? " *" : ""}</Label>
            <Input id="fotos" type="file" accept="image/*" capture="environment" multiple onChange={(e) => setArquivos([...arquivos, ...Array.from(e.target.files ?? [])])} />
            {arquivos.length > 0 && <p className="text-xs text-muted-foreground">{arquivos.length} foto(s) selecionada(s)</p>}
          </div>
          <div className="space-y-1.5"><Label htmlFor="obs-dev">Observações</Label><Textarea id="obs-dev" value={obs} onChange={(e) => setObs(e.target.value)} /></div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cancelar</Button>
          <Button variant="destructive" onClick={submit} disabled={salvar.isPending}>{salvar.isPending ? "Salvando…" : "Registrar recusa"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function PendenciasFornecedor({ fornecedor }: { fornecedor: string }) {
  const { data = [] } = useQuery({ queryKey: ["pendencias-fornecedor", fornecedor], queryFn: () => cargasService.pendenciasDoFornecedor(fornecedor) });
  if (data.length === 0) return null;
  return (
    <section className="rounded-xl border border-chart-4/40 bg-chart-4/5 p-5 space-y-2">
      <h2 className="font-semibold">Pendências Consinco deste fornecedor ({data.length})</h2>
      <p className="text-sm text-muted-foreground">{data.slice(0, 10).map((p) => `NF ${p.numero_nota ?? "?"}`).join(", ")}</p>
      <Link to="/notas/pendencias" className="text-sm underline">Ver pendências</Link>
    </section>
  );
}
