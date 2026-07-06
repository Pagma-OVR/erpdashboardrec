import { statusInfo, prioridadeInfo, type NotaStatus, type NotaPrioridade } from "@/lib/notas";
import { cn } from "@/lib/utils";

export function StatusBadge({ status, className }: { status: NotaStatus | null | undefined; className?: string }) {
  const i = statusInfo(status);
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap", i.color, className)}>
      <span className={cn("h-1.5 w-1.5 rounded-full", i.dot)} />
      {i.label}
    </span>
  );
}

export function PrioridadeBadge({ prioridade, className }: { prioridade: NotaPrioridade | null | undefined; className?: string }) {
  const i = prioridadeInfo(prioridade);
  return (
    <span className={cn("inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium", i.color, className)}>
      {i.label}
    </span>
  );
}
