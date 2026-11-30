import { pageHead } from "@/lib/page-head";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertTriangle, CheckCircle2, MessageSquare, Plus, RefreshCw, Trash2, FileWarning, ArrowLeft, RotateCcw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import {
  autoResolverPendencias,
  excluirPendencia,
  justificarPendencia,
  listarPendencias,
  reabrirPendencia,
  type NotaPendencia,
} from "@/services/pendencias.service";

export const Route = createFileRoute("/_authenticated/notas/pendencias")({
  head: () => pageHead("Pendências de notas", "Acompanhe, justifique e resolva notas de devolução pendentes no MamboDock."),
  component: Pendencias,
});

function Pendencias() {
  const qc = useQueryClient();
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<"pendente" | "resolvida" | "justificada" | "todas">("pendente");
  const [justificar, setJustificar] = useState<NotaPendencia | null>(null);
  const [motivo, setMotivo] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [autoResolvido, setAutoResolvido] = useState(false);

  const { data = [], isLoading } = useQuery({
    queryKey: ["notas-pendencias"],
    queryFn: listarPendencias,
  });

  // Auto-resolve na primeira carga
  useEffect(() => {
    if (autoResolvido) return;
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) return;
      try {
        const n = await autoResolverPendencias(u.user.id);
        if (n > 0) {
          toast.success(`${n} pendência(s) foram resolvidas automaticamente.`);
          qc.invalidateQueries({ queryKey: ["notas-pendencias"] });
        }
      } catch { /* ignore */ }
      setAutoResolvido(true);
    })();
  }, [autoResolvido, qc]);

  const filtrado = useMemo(() => {
    const b = busca.trim().toLowerCase();
    return data.filter((p) => {
      if (filtro !== "todas" && p.status !== filtro) return false;
      if (!b) return true;
      return (
        p.numero_nota.toLowerCase().includes(b) ||
        p.fornecedor.toLowerCase().includes(b) ||
        (p.cnpj_fornecedor ?? "").includes(b)
      );
    });
  }, [data, busca, filtro]);

  const contagens = useMemo(() => {
    const c = { pendente: 0, resolvida: 0, justificada: 0 };
    for (const p of data) c[p.status]++;
    return c;
  }, [data]);

  const confirmarJustificativa = async () => {
    if (!justificar) return;
    if (!motivo.trim()) return toast.error("Informe o motivo.");
    setSalvando(true);
    try {
      await justificarPendencia(justificar.id, motivo.trim());
      toast.success("Pendência justificada.");
      qc.invalidateQueries({ queryKey: ["notas-pendencias"] });
      setJustificar(null);
      setMotivo("");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro ao salvar.");
    } finally {
      setSalvando(false);
    }
  };

  const executarAutoResolver = async () => {
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) return;
    const n = await autoResolverPendencias(u.user.id);
    toast.success(`${n} pendência(s) resolvidas.`);
    qc.invalidateQueries({ queryKey: ["notas-pendencias"] });
  };

  const remover = async (p: NotaPendencia) => {
    if (!confirm(`Excluir pendência da nota ${p.numero_nota}?`)) return;
    try {
      await excluirPendencia(p.id);
      toast.success("Pendência excluída.");
      qc.invalidateQueries({ queryKey: ["notas-pendencias"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro.");
    }
  };

  const reabrir = async (p: NotaPendencia) => {
    try {
      await reabrirPendencia(p.id);
      toast.success("Pendência reaberta.");
      qc.invalidateQueries({ queryKey: ["notas-pendencias"] });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Erro.");
    }
  };

  return (
    <div className="space-y-6">
      <header className="flex items-start sm:items-center justify-between gap-3 flex-col sm:flex-row">
        <div>
          <Button asChild variant="ghost" size="sm" className="mb-2 -ml-2">
            <Link to="/notas"><ArrowLeft className="h-4 w-4 mr-1.5" />Notas</Link>
          </Button>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Pendências de notas</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Notas identificadas no CONSINCO/TOTVS que ainda não foram cadastradas.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={executarAutoResolver}>
            <RefreshCw className="h-4 w-4 mr-1.5" /> Reconciliar
          </Button>
          <Button asChild>
            <Link to="/notas/validar"><Plus className="h-4 w-4 mr-1.5" /> Validar lote</Link>
          </Button>
        </div>
      </header>

      <div className="grid grid-cols-3 gap-3">
        <TabButton active={filtro === "pendente"} onClick={() => setFiltro("pendente")} tone="warn"
          label="Pendentes" count={contagens.pendente} icon={<AlertTriangle className="h-4 w-4" />} />
        <TabButton active={filtro === "resolvida"} onClick={() => setFiltro("resolvida")} tone="ok"
          label="Resolvidas" count={contagens.resolvida} icon={<CheckCircle2 className="h-4 w-4" />} />
        <TabButton active={filtro === "justificada"} onClick={() => setFiltro("justificada")} tone="info"
          label="Justificadas" count={contagens.justificada} icon={<MessageSquare className="h-4 w-4" />} />
      </div>

      <div className="rounded-xl border bg-card p-4 shadow-sm">
        <Input placeholder="Buscar por número, fornecedor ou CNPJ…" value={busca} onChange={(e) => setBusca(e.target.value)} />
      </div>

      <div className="rounded-xl border bg-card shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
              <tr>
                <th className="text-left px-4 py-3">Número</th>
                <th className="text-left px-4 py-3">Fornecedor</th>
                <th className="text-left px-4 py-3">CNPJ</th>
                <th className="text-left px-4 py-3">Emissão</th>
                <th className="text-right px-4 py-3">Valor</th>
                <th className="text-left px-4 py-3">Situação</th>
                <th className="text-right px-4 py-3">Ações</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr><td colSpan={7} className="px-4 py-12 text-center text-muted-foreground">Carregando…</td></tr>
              ) : filtrado.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-16 text-center">
                    <FileWarning className="h-8 w-8 mx-auto text-muted-foreground mb-2" />
                    <p className="text-muted-foreground">Nenhuma pendência {filtro !== "todas" && `(${filtro})`}.</p>
                  </td>
                </tr>
              ) : (
                filtrado.map((p) => (
                  <tr key={p.id} className="border-t hover:bg-accent/30">
                    <td className="px-4 py-3 font-medium">{p.numero_nota}</td>
                    <td className="px-4 py-3">{p.fornecedor}</td>
                    <td className="px-4 py-3 text-muted-foreground">{p.cnpj_fornecedor ?? "—"}</td>
                    <td className="px-4 py-3 text-muted-foreground">{p.data_emissao ?? "—"}</td>
                    <td className="px-4 py-3 text-right">
                      {p.valor_nota != null
                        ? Number(p.valor_nota).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
                        : "—"}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={p.status} motivo={p.motivo_justificativa} />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        {p.status === "pendente" && (
                          <>
                            <Button asChild size="sm" variant="outline">
                              <Link to="/notas/nova"><Plus className="h-3.5 w-3.5 mr-1" />Cadastrar</Link>
                            </Button>
                            <Button size="sm" variant="ghost" onClick={() => { setJustificar(p); setMotivo(""); }}>
                              <MessageSquare className="h-4 w-4" />
                            </Button>
                          </>
                        )}
                        {p.status !== "pendente" && (
                          <Button size="sm" variant="ghost" onClick={() => reabrir(p)} title="Reabrir">
                            <RotateCcw className="h-4 w-4" />
                          </Button>
                        )}
                        <Button size="sm" variant="ghost" onClick={() => remover(p)} className="text-destructive hover:text-destructive">
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Dialog open={!!justificar} onOpenChange={(o) => !o && setJustificar(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Justificar pendência — nota {justificar?.numero_nota}</DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <Label>Motivo pelo qual a nota não foi registrada</Label>
            <Textarea rows={4} value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Ex.: nota cancelada, já baixada em outro sistema…" />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setJustificar(null)} disabled={salvando}>Cancelar</Button>
            <Button onClick={confirmarJustificativa} disabled={salvando}>
              {salvando ? "Salvando…" : "Salvar justificativa"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function TabButton({
  active, onClick, label, count, icon, tone,
}: {
  active: boolean; onClick: () => void; label: string; count: number; icon: React.ReactNode;
  tone: "ok" | "warn" | "info";
}) {
  const toneCls = tone === "ok" ? "border-emerald-500/30" : tone === "warn" ? "border-amber-500/30" : "border-sky-500/30";
  return (
    <button
      onClick={onClick}
      className={`rounded-xl border p-3 text-left transition-colors ${toneCls} ${active ? "bg-accent" : "bg-card hover:bg-accent/40"}`}
    >
      <div className="flex items-center gap-2 text-xs text-muted-foreground">{icon}{label}</div>
      <div className="text-2xl font-bold tabular-nums mt-1">{count}</div>
    </button>
  );
}

function StatusBadge({ status, motivo }: { status: NotaPendencia["status"]; motivo: string | null }) {
  const map: Record<NotaPendencia["status"], string> = {
    pendente: "bg-warning/10 text-warning",
    resolvida: "bg-success/10 text-success",
    justificada: "bg-info/10 text-info",
  };
  return (
    <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ${map[status]}`} title={motivo ?? undefined}>
      {status}
    </span>
  );
}
