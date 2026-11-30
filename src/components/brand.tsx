import { Warehouse } from "lucide-react";
import mamboLogo from "@/assets/mambo-logo.gif.asset.json";
import { cn } from "@/lib/utils";

export function Brand({ compact = false, inverse = false }: { compact?: boolean; inverse?: boolean }) {
  return (
    <div className={cn("flex min-w-0 items-center gap-3", inverse ? "text-sidebar-foreground" : "text-foreground")}>
      <img src={mamboLogo.url} width={44} height={44} alt="Supermercados Mambo" className="h-11 w-11 shrink-0 rounded-md" />
      {!compact && <div className="min-w-0">
        <div className="flex items-center gap-2"><span className="font-display text-2xl font-semibold leading-none">Mambo<span className="text-primary">Dock</span></span><Warehouse className="h-4 w-4 shrink-0 text-primary" /></div>
        <span className={cn("mt-1.5 block text-[10px] font-medium", inverse ? "text-sidebar-foreground/65" : "text-muted-foreground")}>Recebimento e devoluções · Mambo</span>
      </div>}
    </div>
  );
}
