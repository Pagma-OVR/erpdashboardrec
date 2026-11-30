import { useState } from "react";
import { DndContext, DragOverlay, PointerSensor, TouchSensor, KeyboardSensor, useSensor, useSensors, useDraggable, useDroppable, type DragEndEvent } from "@dnd-kit/core";
import { Truck, FileText, Package, Warehouse, Clock, ClipboardCheck, TriangleAlert, CheckCheck, GripVertical, ArrowUpRight, CircleDashed } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { CargaStatusBadge, TempoPatio } from "@/components/carga-ui";
import { TRANSICOES, formatMinutos, temposCarga, type CargaStatus } from "@/lib/cargas";
import type { Carga } from "@/services/cargas.service";
import { cn } from "@/lib/utils";

type BoardColumnDefinition = { titulo: string; status: CargaStatus[]; Icon: React.ComponentType<{ className?: string }>; color: string; rail: string; empty: string };
const COLUMNS: BoardColumnDefinition[] = [
  { titulo: "Aguardando", status: ["aguardando_triagem"], Icon: Clock, color: "text-muted-foreground", rail: "bg-muted-foreground", empty: "Nenhuma carga na espera" },
  { titulo: "Triagem fiscal", status: ["em_triagem"], Icon: ClipboardCheck, color: "text-warning", rail: "bg-warning", empty: "Triagem em dia" },
  { titulo: "Doca / conferência", status: ["em_doca", "em_conferencia"], Icon: Warehouse, color: "text-info", rail: "bg-info", empty: "Nenhuma carga na doca" },
  { titulo: "Divergência", status: ["com_divergencia"], Icon: TriangleAlert, color: "text-destructive", rail: "bg-destructive", empty: "Nenhuma divergência" },
  { titulo: "Finalizadas", status: ["finalizada"], Icon: CheckCheck, color: "text-success", rail: "bg-success", empty: "Nenhuma carga finalizada" },
];

type BoardProps = { cargas: Carga[]; notas: Map<string, number>; agora: string; loading: boolean; selected?: string; preview: boolean; onOpen: (carga: Carga) => void; onMove: (carga: Carga, status: CargaStatus) => void; onRegister: () => void };
export function CargaQuadro({ cargas, notas, agora, loading, selected, preview, onOpen, onMove, onRegister }: BoardProps) {
  const [dragged, setDragged] = useState<Carga | null>(null);
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 8 } }), useSensor(TouchSensor, { activationConstraint: { delay: 160, tolerance: 8 } }), useSensor(KeyboardSensor));
  const end = (event: DragEndEvent) => {
    setDragged(null);
    if (!event.over) return;
    const carga = cargas.find((c) => c.id === String(event.active.id));
    const col = COLUMNS.find((c) => c.titulo === String(event.over?.id));
    if (!carga || !col || col.status.includes(carga.status)) return;
    const next = col.status.find((s) => TRANSICOES[carga.status].includes(s));
    if (next) onMove(carga, next);
  };
  return (
    <DndContext sensors={sensors} onDragStart={(e) => setDragged(cargas.find((c) => c.id === String(e.active.id)) ?? null)} onDragEnd={end} onDragCancel={() => setDragged(null)} accessibility={{ screenReaderInstructions: { draggable: "Para mover a carga, pressione espaço, use as setas e pressione espaço novamente. Escape cancela." }, announcements: { onDragStart: () => "Carga selecionada para movimentação.", onDragOver: ({ over }) => over ? `Destino: ${String(over.id)}.` : "Fora do quadro.", onDragEnd: () => "Movimentação encerrada. Confirme a mudança de etapa.", onDragCancel: () => "Movimentação cancelada." } }}>
      <div className="grid auto-cols-[minmax(224px,1fr)] grid-flow-col gap-3 overflow-x-auto pb-4 snap-x snap-mandatory" aria-label="Quadro de cargas">
        {COLUMNS.map((col) => {
          const lista = cargas.filter((c) => col.status.includes(c.status)).sort((a, b) => a.chegada_em.localeCompare(b.chegada_em));
          return <BoardColumn key={col.titulo} col={col} count={lista.length} available={!dragged || col.status.includes(dragged.status) || col.status.some((s) => TRANSICOES[dragged.status].includes(s))}>
            {loading ? <div className="space-y-3 px-2"><Skeleton className="h-44 w-full" /><Skeleton className="h-36 w-full" /></div> : lista.length === 0 ? <div className="flex min-h-52 flex-col items-center justify-center gap-3 px-4 py-8 text-center text-muted-foreground"><CircleDashed className="h-8 w-8 opacity-40" /><p className="text-xs">{col.empty}</p>{col.titulo === "Aguardando" && <Button size="sm" variant="link" onClick={onRegister}>Registrar chegada <ArrowUpRight /></Button>}</div> : <div className="space-y-3 px-2 pb-2">{lista.map((c) => <DraggableCard key={c.id} carga={c} agora={agora} nf={notas.get(c.id) ?? 0} selected={selected === c.id} onOpen={() => onOpen(c)} disabled={preview || c.status === "finalizada" || c.status === "cancelada"} />)}</div>}
          </BoardColumn>;
        })}
      </div>
      <DragOverlay>{dragged ? <div className="rotate-2 shadow-lg"><CardContent carga={dragged} agora={agora} nf={notas.get(dragged.id) ?? 0} /></div> : null}</DragOverlay>
    </DndContext>
  );
}

function BoardColumn({ col, count, available, children }: { col: typeof COLUMNS[number]; count: number; available: boolean; children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: col.titulo, disabled: !available });
  return <section ref={setNodeRef} className={cn("board-column min-w-0 snap-start bg-muted/60 transition-colors", isOver && "bg-accent ring-2 ring-primary", !available && "opacity-45")}>
    <div className={cn("h-0.5", col.rail)} />
    <div className="flex min-h-16 items-center gap-2 px-3"><col.Icon className={cn("h-4 w-4 shrink-0", col.color)} /><h3 className="min-w-0 flex-1 text-[13px] font-semibold">{col.titulo}</h3><span className="rounded-full bg-card px-2 py-0.5 text-[11px] font-semibold tabular-nums">{count}</span></div>
    {children}
  </section>;
}
function DraggableCard({ carga, agora, nf, selected, onOpen, disabled }: { carga: Carga; agora: string; nf: number; selected: boolean; onOpen: () => void; disabled: boolean }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: carga.id, disabled });
  return <article ref={setNodeRef} className={cn("load-card relative rounded-md border bg-card shadow-panel transition-opacity", carga.status === "com_divergencia" && "border-destructive/50 border-l-[3px]", selected && "ring-2 ring-primary", isDragging && "opacity-30")}>
    <Button variant="ghost" onClick={onOpen} className="block h-auto w-full whitespace-normal p-0 text-left hover:bg-accent/25" aria-label={`Abrir carga de ${carga.fornecedor}`}><CardContent carga={carga} agora={agora} nf={nf} /></Button>
    {!disabled && <Button size="icon" variant="ghost" className="absolute bottom-2 right-2 h-8 w-8 cursor-grab touch-none text-muted-foreground active:cursor-grabbing" title="Mover carga" aria-label={`Mover carga de ${carga.fornecedor}`} {...attributes} {...listeners}><GripVertical /></Button>}
  </article>;
}
function CardContent({ carga, agora, nf }: { carga: Carga; agora: string; nf: number }) {
  const start = carga.status === "aguardando_triagem" ? carga.chegada_em : carga.status === "em_triagem" ? carga.triagem_inicio_em : carga.status === "em_doca" ? carga.liberacao_doca_em : carga.conferencia_inicio_em;
  const etapa = start ? Math.max(0, Math.round((new Date(carga.saida_em ?? agora).getTime() - new Date(start).getTime()) / 60000)) : null;
  return <div className="min-w-0 rounded-md bg-card p-3.5">
    <div className="mb-3 flex items-center justify-between gap-2"><span className="inline-flex min-w-0 items-center gap-1.5 text-[11px] font-medium text-muted-foreground"><Truck className="h-3.5 w-3.5 shrink-0" />Carga</span><ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" /></div>
    <h4 className="min-h-10 break-words text-sm font-semibold leading-5 [overflow-wrap:anywhere]">{carga.fornecedor}</h4>
    <p className="mt-2 break-words text-xs font-semibold tabular-nums [overflow-wrap:anywhere]">{carga.placa || "Sem placa"}</p>
    <div className="my-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-medium text-muted-foreground"><span className="inline-flex items-center gap-1"><FileText className="h-3.5 w-3.5" />{nf} NF</span><span className="inline-flex items-center gap-1"><Package className="h-3.5 w-3.5" />{carga.volumes?.toLocaleString("pt-BR") ?? "—"} vol.</span>{carga.doca && <span className="inline-flex items-center gap-1"><Warehouse className="h-3.5 w-3.5" />Doca {carga.doca}</span>}</div>
    <CargaStatusBadge status={carga.status} />
    <div className="mt-3 border-t pt-3"><div className="flex items-center justify-between gap-2"><span className="text-[10px] font-medium text-muted-foreground">Tempo no pátio</span><TempoPatio minutos={temposCarga(carga, agora).patio} /></div><p className="mt-1.5 pr-7 text-[10px] font-medium text-muted-foreground">{carga.status === "finalizada" ? "Concluída" : `${formatMinutos(etapa)} na etapa`}</p></div>
  </div>;
}
