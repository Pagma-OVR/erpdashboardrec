import { Link } from "@tanstack/react-router";
import { Loader2, CheckCircle2, AlertCircle, X, XCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useSyncJob } from "@/contexts/sync-job-context";

export function SyncJobWidget() {
  const { job, cancelar, limpar } = useSyncJob();
  if (!job) return null;

  const { progresso, status } = job;
  const pct = progresso.total > 0
    ? Math.min(100, Math.round((progresso.processados / progresso.total) * 100))
    : 0;

  const icon =
    status === "rodando" ? <Loader2 className="h-4 w-4 animate-spin text-primary" />
    : status === "concluido" ? <CheckCircle2 className="h-4 w-4 text-emerald-600" />
    : status === "cancelado" ? <XCircle className="h-4 w-4 text-muted-foreground" />
    : <AlertCircle className="h-4 w-4 text-destructive" />;

  const titulo =
    status === "rodando" ? "Importando catálogo..."
    : status === "concluido" ? "Importação concluída"
    : status === "cancelado" ? "Importação cancelada"
    : "Falha na importação";

  return (
    <div className="fixed bottom-4 right-4 z-50 w-[340px] rounded-xl border bg-card shadow-lg p-3">
      <div className="flex items-start gap-2">
        <div className="mt-0.5">{icon}</div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <div className="text-sm font-semibold truncate">{titulo}</div>
            {status !== "rodando" && (
              <button onClick={limpar} className="text-muted-foreground hover:text-foreground" aria-label="Fechar">
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <div className="text-xs text-muted-foreground truncate">{job.nomeArquivo}</div>

          <div className="mt-2 h-1.5 rounded-full bg-muted overflow-hidden">
            <div
              className={`h-full transition-all ${status === "erro" ? "bg-destructive" : status === "cancelado" ? "bg-muted-foreground" : "bg-primary"}`}
              style={{ width: `${status === "rodando" ? pct : 100}%` }}
            />
          </div>

          <div className="mt-1.5 flex items-center justify-between text-[11px] text-muted-foreground tabular-nums">
            <span>{progresso.processados} / {progresso.total || "?"}</span>
            <span>{pct}%</span>
          </div>

          <div className="mt-2 grid grid-cols-4 gap-1 text-center text-[10px]">
            <Stat label="Novos" value={progresso.novos} tone="emerald" />
            <Stat label="Atualiz." value={progresso.atualizados} tone="blue" />
            <Stat label="Iguais" value={progresso.inalterados} />
            <Stat label="Erros" value={progresso.erros} tone={progresso.erros ? "red" : "muted"} />
          </div>

          {job.erro && status === "erro" && (
            <div className="mt-2 text-xs text-destructive line-clamp-2">{job.erro}</div>
          )}

          <div className="mt-2 flex justify-end gap-1.5">
            {status === "rodando" && (
              <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={cancelar}>
                Cancelar
              </Button>
            )}
            {status === "concluido" && (
              <Button asChild size="sm" variant="outline" className="h-7 text-xs">
                <Link to="/catalogo">Ver catálogo</Link>
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value, tone = "muted" }: { label: string; value: number; tone?: "muted" | "emerald" | "blue" | "red" }) {
  const cls =
    tone === "emerald" ? "text-emerald-600"
    : tone === "blue" ? "text-blue-600"
    : tone === "red" ? "text-destructive"
    : "text-foreground";
  return (
    <div className="rounded border bg-background py-1">
      <div className={`text-sm font-semibold tabular-nums ${cls}`}>{value}</div>
      <div className="text-[9px] uppercase tracking-wide text-muted-foreground">{label}</div>
    </div>
  );
}
