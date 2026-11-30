import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { CARGA_STATUS_LABEL, nivelAlerta, formatMinutos, type CargaStatus } from "@/lib/cargas";

const STATUS_CLASS: Record<CargaStatus, string> = {
  aguardando_triagem: "bg-muted text-foreground",
  em_triagem: "bg-chart-4/15 text-chart-4 border-chart-4/30",
  em_doca: "bg-chart-2/15 text-chart-2 border-chart-2/30",
  em_conferencia: "bg-primary/15 text-primary border-primary/30",
  com_divergencia: "bg-destructive/15 text-destructive border-destructive/30",
  finalizada: "bg-chart-3/15 text-chart-3 border-chart-3/30",
  cancelada: "bg-muted text-muted-foreground line-through",
};

export function CargaStatusBadge({ status }: { status: CargaStatus }) {
  return (
    <Badge variant="outline" className={cn("whitespace-nowrap", STATUS_CLASS[status])}>
      {CARGA_STATUS_LABEL[status]}
    </Badge>
  );
}

export function TempoPatio({ minutos }: { minutos: number | null }) {
  const n = nivelAlerta(minutos);
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold tabular-nums",
        n === "ok" && "bg-chart-3/15 text-chart-3",
        n === "atencao" && "bg-chart-4/20 text-chart-4",
        n === "critico" && "bg-destructive/15 text-destructive",
      )}
    >
      {formatMinutos(minutos)}
    </span>
  );
}
