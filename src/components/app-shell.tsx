import { useState, type ReactNode } from "react";
import { Link, useRouterState, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { FileText, Plus, LogOut, Menu, Receipt, UserCog, FileWarning, ClipboardCheck, Camera, Warehouse, PanelLeftClose, PanelLeftOpen, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Brand } from "@/components/brand";
import { VisualModeControl } from "@/components/visual-theme";
import { cn } from "@/lib/utils";

type NavItem = { label: string; to: string; icon: React.ComponentType<{ className?: string }>; count?: "notas" | "pendencias" | "canhotos" };
const NAV_SECTIONS: { label: string; items: NavItem[] }[] = [
  { label: "Recebimento", items: [{ label: "Recebimento", to: "/recebimento", icon: Warehouse }] },
  { label: "Devoluções", items: [
    { label: "Notas de devolução", to: "/notas", icon: FileText, count: "notas" },
    { label: "Registrar nota", to: "/notas/nova", icon: Plus },
    { label: "Notas por foto", to: "/notas/lote", icon: Camera },
    { label: "Validar Consinco", to: "/notas/validar", icon: ClipboardCheck },
    { label: "Pendências", to: "/notas/pendencias", icon: FileWarning, count: "pendencias" },
    { label: "Canhotos retidos", to: "/canhotos", icon: Receipt, count: "canhotos" },
  ] },
  { label: "Conta", items: [{ label: "Minha Conta", to: "/perfil", icon: UserCog }] },
];

export function AppShell({ children }: { children: ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();
  const isActive = (to: string) => to === "/notas" ? pathname === to || (/^\/notas\/[^/]+/.test(pathname) && !["/notas/nova", "/notas/lote", "/notas/validar", "/notas/pendencias"].includes(pathname)) : pathname === to || pathname.startsWith(to + "/");
  const active = NAV_SECTIONS.flatMap((s) => s.items).find((i) => isActive(i.to));
  const { data: counts } = useQuery({
    queryKey: ["navigation-counts"], refetchInterval: 30000,
    queryFn: async () => {
      const [notas, pendencias, canhotos] = await Promise.all([
        supabase.from("notas_fiscais").select("id", { head: true, count: "exact" }).not("status_devolucao", "in", "(concluida,cancelada)"),
        supabase.from("notas_pendencias").select("id", { head: true, count: "exact" }).eq("status", "pendente"),
        supabase.from("canhotos_retidos").select("id", { head: true, count: "exact" }).eq("status", "pendente"),
      ]);
      return { notas: notas.error ? null : notas.count, pendencias: pendencias.error ? null : pendencias.count, canhotos: canhotos.error ? null : canhotos.count };
    },
  });
  const handleSignOut = async () => {
    await supabase.auth.signOut(); toast.success("Sessão encerrada"); navigate({ to: "/auth", replace: true });
  };
  const sidebar = (mini: boolean, close?: () => void) => (
    <>
      <Link to="/recebimento" onClick={close} className={cn("flex h-24 shrink-0 items-center border-b border-sidebar-border", mini ? "justify-center px-2" : "px-5")} aria-label="MamboDock · Recebimento"><Brand compact={mini} inverse /></Link>
      <nav aria-label="Navegação principal" className="flex-1 space-y-7 overflow-y-auto px-3 py-7">
        {NAV_SECTIONS.map((section) => <div key={section.label} className="space-y-1.5">
          {!mini && <p className="mb-3 px-3 text-[10px] font-semibold uppercase text-sidebar-foreground/55">{section.label}</p>}
          {section.items.map(({ to, label, icon: Icon, count }) => {
            const value = count ? counts?.[count] : null;
            return <Button asChild key={to} variant="ghost" title={mini ? label : undefined} className={cn("h-12 w-full rounded-md px-3 text-sm font-medium hover:bg-sidebar-accent hover:text-sidebar-foreground", mini ? "justify-center" : "justify-start", isActive(to) ? "bg-sidebar-primary text-sidebar-primary-foreground hover:bg-sidebar-primary/90 shadow-panel" : "text-sidebar-foreground/75")}>
              <Link to={to} onClick={close} aria-current={isActive(to) ? "page" : undefined} aria-label={mini ? label : undefined}>
                <Icon className="h-5 w-5 shrink-0" />
                {!mini && <><span className="min-w-0 flex-1 text-left">{label}</span>{value != null && value > 0 && <span className="rounded bg-sidebar-foreground/10 px-1.5 py-0.5 text-[10px] tabular-nums">{value > 999 ? "999+" : value}</span>}</>}
              </Link>
            </Button>;
          })}
        </div>)}
      </nav>
      <div className="shrink-0 border-t border-sidebar-border p-3">
        {!mini && <p className="mb-4 px-3 text-[10px] font-medium text-sidebar-foreground/45">SUPERMERCADOS MAMBO</p>}
        <Button variant="ghost" className={cn("h-12 w-full text-sidebar-foreground/65 hover:bg-sidebar-accent hover:text-sidebar-foreground", mini ? "justify-center" : "justify-start")} onClick={handleSignOut} title="Sair" aria-label="Sair"><LogOut />{!mini && "Sair"}</Button>
      </div>
    </>
  );
  return (
    <div className="flex min-h-dvh w-full bg-background">
      <a href="#conteudo" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:bg-card focus:p-4">Ir para o conteúdo</a>
      <aside className={cn("sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground lg:flex", collapsed ? "w-20" : "w-64")}>{sidebar(collapsed)}</aside>
      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-40 grid h-[72px] grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b bg-card px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <Button size="icon" variant="ghost" className="lg:hidden h-12 w-12" onClick={() => setMobileOpen(true)} aria-label="Abrir menu"><Menu /></Button>
            <Button size="icon" variant="ghost" className="hidden lg:inline-flex" onClick={() => setCollapsed((v) => !v)} aria-label={collapsed ? "Expandir menu" : "Recolher menu"} title={collapsed ? "Expandir menu" : "Recolher menu"}>{collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}</Button>
            <div className="hidden min-w-0 items-center gap-2 text-xs text-muted-foreground sm:flex"><span className="shrink-0 font-semibold">MAMBO</span><ChevronRight className="h-3 w-3 shrink-0" /><span className="truncate">{active?.label ?? "Recebimento"}</span></div>
            <span className="font-display text-xl font-semibold sm:hidden">Mambo<span className="text-primary">Dock</span></span>
          </div>
          <div className="flex shrink-0 items-center gap-4"><VisualModeControl /><Button variant="ghost" asChild size="icon" className="hidden rounded-full border sm:inline-flex" title="Minha Conta"><Link to="/perfil" aria-label="Minha Conta"><UserCog /></Link></Button></div>
        </header>
        <main id="conteudo" className="app-content mx-auto w-full max-w-[1600px] p-4 pb-24 sm:p-6 sm:pb-24 lg:p-8">{children}</main>
      </div>
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}><SheetContent side="left" className="flex h-dvh w-[min(320px,90vw)] flex-col gap-0 border-sidebar-border bg-sidebar p-0 text-sidebar-foreground [&>button]:text-sidebar-foreground [&>button]:bg-sidebar">
        <SheetHeader className="sr-only"><SheetTitle>Menu MamboDock</SheetTitle><SheetDescription>Recebimento, devoluções e conta</SheetDescription></SheetHeader>
        {sidebar(false, () => setMobileOpen(false))}
      </SheetContent></Sheet>
    </div>
  );
}
