import { Clock, ClipboardCheck, Warehouse, PackageCheck, TriangleAlert, CheckCheck, CircleX } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { CARGA_STATUS_LABEL, nivelAlerta, formatMinutos, type CargaStatus } from "@/lib/cargas";

const STATUS_CLASS: Record<CargaStatus, string> = {
  aguardando_triagem: "bg-muted text-foreground",
  em_triagem: "bg-warning/10 text-warning border-warning/20",
  em_doca: "bg-info/10 text-info border-info/20",
  em_conferencia: "bg-info/10 text-info border-info/20",
  com_divergencia: "bg-destructive/15 text-destructive border-destructive/30",
  finalizada: "bg-success/10 text-success border-success/20",
  cancelada: "bg-muted text-muted-foreground line-through",
};

const STATUS_ICON = { aguardando_triagem: Clock, em_triagem: ClipboardCheck, em_doca: Warehouse, em_conferencia: PackageCheck, com_divergencia: TriangleAlert, finalizada: CheckCheck, cancelada: CircleX };

export function CargaStatusBadge({ status }: { status: CargaStatus }) {
  const Icon = STATUS_ICON[status];
  return (
    <Badge variant="outline" className={cn("max-w-full gap-1.5 whitespace-normal text-[10px] font-semibold", STATUS_CLASS[status])}>
      <Icon className="h-3 w-3 shrink-0" />{CARGA_STATUS_LABEL[status]}
    </Badge>
  );
}

export function TempoPatio({ minutos }: { minutos: number | null }) {
  const n = nivelAlerta(minutos);
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold tabular-nums",
        n === "ok" && "bg-muted text-muted-foreground",
        n === "atencao" && "bg-warning/10 text-warning",
        n === "critico" && "bg-destructive/15 text-destructive",
      )}
    >
      {n !== "ok" && <TriangleAlert className="mr-1 h-3 w-3" />} {formatMinutos(minutos)}
    </span>
  );
}
