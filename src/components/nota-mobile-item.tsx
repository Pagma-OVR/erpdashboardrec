import { useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { MoreHorizontal, Eye, Pencil, Download, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { StatusDevolucaoBadge } from "@/components/nota-ciclo";
import { formatDate, type Nota } from "@/lib/notas";
import { emAtraso } from "@/lib/notas-devolucao";

export function NotaMobileItem({ nota, selected, onSelect, onDownload, agora }: { nota: Nota; selected: boolean; onSelect: (checked: boolean) => void; onDownload: () => void; agora: string }) {
  const [actions, setActions] = useState(false);
  const [offset, setOffset] = useState(0);
  const start = useRef<{ x: number; y: number } | null>(null);
  return <li className="min-w-0 overflow-hidden border-b bg-card">
    <div className="touch-pan-y px-4 py-4" style={{ transform: `translateX(${offset}px)` }} onPointerDown={(e) => { if (e.pointerType !== "mouse") start.current = { x: e.clientX, y: e.clientY }; }} onPointerMove={(e) => { if (!start.current) return; const x = e.clientX - start.current.x; const y = e.clientY - start.current.y; if (Math.abs(y) > 16 && Math.abs(y) > Math.abs(x)) { start.current = null; setOffset(0); return; } setOffset(Math.min(0, Math.max(-80, x))); }} onPointerUp={() => { if (offset < -40) setActions(true); start.current = null; setOffset(0); }} onPointerCancel={() => { start.current = null; setOffset(0); }}>
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3">
        <div className="flex h-12 items-center"><Checkbox checked={selected} onCheckedChange={(v) => onSelect(!!v)} aria-label={`Selecionar nota ${nota.numero_nota ?? nota.fornecedor}`} /></div>
        <Link to="/notas/$id" params={{ id: nota.id }} className="min-w-0"><h3 className="break-words text-sm font-semibold [overflow-wrap:anywhere]">{nota.fornecedor}</h3><p className="mt-1 text-xs text-muted-foreground"><FileText className="mr-1 inline h-3 w-3" />NF {nota.numero_nota ?? "s/n"} · {formatDate(nota.data_emissao)}</p></Link>
        <Button size="icon" variant="ghost" onClick={() => setActions((v) => !v)} aria-label="Ações da nota" aria-expanded={actions}><MoreHorizontal /></Button>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2"><StatusDevolucaoBadge status={nota.status_devolucao ?? "emitida"} atraso={emAtraso(nota.status_devolucao ?? "emitida", nota.emitida_em ?? nota.data_cadastro, agora)} /><p className="text-base font-semibold tabular-nums">{nota.valor_nota?.toLocaleString("pt-BR", { style: "currency", currency: "BRL" }) ?? "—"}</p></div>
      <p className="mt-2 line-clamp-2 break-words text-xs text-muted-foreground">{nota.motivo_devolucao}</p>
    </div>
    {actions && <div className="flex flex-wrap gap-2 border-t bg-muted/40 p-3"><Button size="sm" variant="outline" asChild><Link to="/notas/$id" params={{ id: nota.id }}><Eye />Ver nota</Link></Button><Button size="sm" variant="outline" asChild><Link to="/notas/$id/editar" params={{ id: nota.id }}><Pencil />Editar</Link></Button>{nota.arquivo_url && <Button size="sm" variant="outline" onClick={onDownload}><Download />Baixar</Button>}</div>}
  </li>;
}
