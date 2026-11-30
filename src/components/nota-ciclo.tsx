import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertTriangle, CheckCircle2, Circle, Send, FileCheck2, CircleX, FileEdit } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { notasDevolucaoService } from "@/services";
import { formatDateTime } from "@/lib/notas";
import { MOTIVO_LABEL, type DevolucaoMotivo } from "@/lib/cargas";
import {
  ACAO_DEVOLUCAO_LABEL, STATUS_DEVOLUCAO_LABEL, STATUS_DEVOLUCAO_ORDEM, TRANSICOES_DEVOLUCAO,
  DIAS_ALERTA_CREDITO, diasSemCredito, emAtraso, type StatusDevolucao,
} from "@/lib/notas-devolucao";
import { cn } from "@/lib/utils";

const CAMPO: Record<StatusDevolucao, "emitida_em" | "enviada_em" | "creditada_em" | "concluida_em" | "cancelada_em" | null> = {
  rascunho: null, emitida: "emitida_em", enviada: "enviada_em", creditada: "creditada_em", concluida: "concluida_em", cancelada: "cancelada_em",
};

export function StatusDevolucaoBadge({ status, atraso }: { status: StatusDevolucao; atraso?: boolean }) {
  const Icon = atraso ? AlertTriangle : status === "concluida" || status === "creditada" ? CheckCircle2 : status === "cancelada" ? CircleX : status === "enviada" ? Send : status === "rascunho" ? FileEdit : FileCheck2;
  return (
    <span className={cn(
      "inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium",
      status === "concluida" || status === "creditada" ? "bg-success/10 text-success" : status === "cancelada" ? "bg-muted text-muted-foreground" : atraso ? "bg-destructive/10 text-destructive" : "bg-warning/10 text-warning",
    )}>
      <Icon className="h-3 w-3 shrink-0" />
      {STATUS_DEVOLUCAO_LABEL[status]}
    </span>
  );
}

export function NotaCiclo({ notaId }: { notaId: string }) {
  const qc = useQueryClient();
  const { data: c, isLoading, error } = useQuery({ queryKey: ["notas", notaId, "ciclo"], queryFn: () => notasDevolucaoService.obter(notaId) });
  const inv = () => qc.invalidateQueries({ queryKey: ["notas"] });
  const avancar = useMutation({
    mutationFn: (para: StatusDevolucao) => {
      if (!c) throw new Error("Nota indisponível.");
      return notasDevolucaoService.avancar(c, para);
    },
    onSuccess: (_, para) => { inv(); toast.success(STATUS_DEVOLUCAO_LABEL[para]); },
    onError: (e: Error) => toast.error(e.message),
  });
  const classificar = useMutation({
    mutationFn: (p: { tipo_devolucao: "total" | "parcial" | null; motivo_codigo: DevolucaoMotivo | null }) => notasDevolucaoService.classificar(notaId, p),
    onSuccess: inv,
    onError: (e: Error) => toast.error(e.message),
  });

  if (isLoading) return <div className="rounded-xl border bg-card p-6 text-sm text-muted-foreground">Carregando andamento…</div>;
  if (error || !c) return <div className="rounded-xl border bg-card p-6 text-sm text-muted-foreground">Andamento da devolução indisponível.</div>;

  const agora = new Date().toISOString();
  const dias = diasSemCredito(c.status_devolucao, c.emitida_em, agora);
  const atraso = emAtraso(c.status_devolucao, c.emitida_em, agora);
  const etapas: StatusDevolucao[] = c.status_devolucao === "cancelada" ? [...STATUS_DEVOLUCAO_ORDEM.filter((s) => c[CAMPO[s] ?? "emitida_em"] || s === "rascunho"), "cancelada"] : STATUS_DEVOLUCAO_ORDEM;

  return (
    <div className="operational-section space-y-4">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
        <h3 className="font-semibold text-sm min-w-0">Andamento da devolução</h3>
        <StatusDevolucaoBadge status={c.status_devolucao} atraso={atraso} />
      </div>
      {dias != null && (
        <p className={cn("text-xs", atraso ? "text-destructive" : "text-muted-foreground")}>
          {dias} dia(s) sem crédito{atraso ? ` — acima de ${DIAS_ALERTA_CREDITO} dias, cobre o fornecedor` : ""}
        </p>
      )}
      <ol className="space-y-2">
        {etapas.map((s) => {
          const campo = CAMPO[s];
          const quando = campo ? c[campo] : null;
          const feito = s === c.status_devolucao || !!quando;
          return (
            <li key={s} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 text-sm">
              {feito ? <CheckCircle2 className="h-4 w-4 text-primary" /> : <Circle className="h-4 w-4 text-muted-foreground" />}
              <span className={feito ? "" : "text-muted-foreground"}>{STATUS_DEVOLUCAO_LABEL[s]}</span>
              <span className="text-xs tabular-nums text-muted-foreground">{quando ? formatDateTime(quando) : ""}</span>
            </li>
          );
        })}
      </ol>
      {TRANSICOES_DEVOLUCAO[c.status_devolucao].length > 0 && (
        <div className="flex flex-wrap gap-2">
          {TRANSICOES_DEVOLUCAO[c.status_devolucao].map((s) => (
            <Button key={s} size="sm" variant={s === "cancelada" ? "outline" : "default"} disabled={avancar.isPending}
              onClick={() => (s !== "cancelada" || confirm("Cancelar esta nota de devolução?")) && avancar.mutate(s)}>
              {ACAO_DEVOLUCAO_LABEL[s]}
            </Button>
          ))}
        </div>
      )}
      <div className="grid grid-cols-2 gap-3 border-t pt-4">
        <div className="space-y-1.5">
          <Label htmlFor="tipo-dev">Tipo</Label>
          <select id="tipo-dev" value={c.tipo_devolucao ?? ""} className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
            onChange={(e) => classificar.mutate({ tipo_devolucao: (e.target.value || null) as "total" | "parcial" | null, motivo_codigo: c.motivo_codigo })}>
            <option value="">Não informado</option>
            <option value="parcial">Parcial</option>
            <option value="total">Total</option>
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="motivo-dev">Motivo padrão</Label>
          <select id="motivo-dev" value={c.motivo_codigo ?? ""} className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
            onChange={(e) => classificar.mutate({ tipo_devolucao: c.tipo_devolucao, motivo_codigo: (e.target.value || null) as DevolucaoMotivo | null })}>
            <option value="">Não classificado</option>
            {(Object.keys(MOTIVO_LABEL) as DevolucaoMotivo[]).map((m) => <option key={m} value={m}>{MOTIVO_LABEL[m]}</option>)}
          </select>
        </div>
      </div>
    </div>
  );
}
