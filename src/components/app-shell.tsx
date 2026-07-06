import { useState, type ReactNode } from "react";
import { Link, useRouterState, useNavigate } from "@tanstack/react-router";
import {
  LayoutDashboard,
  FileText,
  Building2,
  BarChart3,
  Users,
  Settings,
  LogOut,
  Menu,
  X,
  Plus,
} from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type NavItem = { label: string; to: string; icon: React.ComponentType<{ className?: string }> };

const NAV: NavItem[] = [
  { label: "Dashboard",     to: "/dashboard",     icon: LayoutDashboard },
  { label: "Notas Fiscais", to: "/notas",         icon: FileText },
  { label: "Fornecedores",  to: "/fornecedores",  icon: Building2 },
  { label: "Relatórios",    to: "/relatorios",    icon: BarChart3 },
  { label: "Usuários",      to: "/usuarios",      icon: Users },
  { label: "Configurações", to: "/configuracoes", icon: Settings },
];

export function AppShell({ children }: { children: ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();

  const isActive = (to: string) =>
    to === "/dashboard" ? pathname === to : pathname === to || pathname.startsWith(to + "/");

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    toast.success("Sessão encerrada");
    navigate({ to: "/auth", replace: true });
  };

  const current = NAV.find((i) => isActive(i.to));

  return (
    <div className="min-h-screen w-full bg-background flex">
      <aside className="hidden lg:flex w-64 shrink-0 flex-col bg-sidebar text-sidebar-foreground border-r border-sidebar-border">
        <SidebarContent isActive={isActive} onSignOut={handleSignOut} />
      </aside>

      <div className="lg:hidden fixed top-0 inset-x-0 z-40 flex items-center justify-between h-14 px-4 bg-sidebar text-sidebar-foreground border-b border-sidebar-border">
        <Link to="/dashboard" className="flex items-center gap-2">
          <div className="grid h-8 w-8 place-items-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
            <FileText className="h-4 w-4" />
          </div>
          <span className="font-semibold">NotaFiscal</span>
        </Link>
        <button onClick={() => setMobileOpen(true)} className="p-2 rounded-md hover:bg-sidebar-accent" aria-label="Abrir menu">
          <Menu className="h-5 w-5" />
        </button>
      </div>

      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50">
          <div className="absolute inset-0 bg-black/50" onClick={() => setMobileOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 bg-sidebar text-sidebar-foreground flex flex-col">
            <div className="flex items-center justify-end p-2">
              <button onClick={() => setMobileOpen(false)} className="p-2 rounded-md hover:bg-sidebar-accent" aria-label="Fechar menu">
                <X className="h-5 w-5" />
              </button>
            </div>
            <SidebarContent isActive={isActive} onSignOut={handleSignOut} onNavigate={() => setMobileOpen(false)} />
          </aside>
        </div>
      )}

      <main className="flex-1 min-w-0 pt-14 lg:pt-0 flex flex-col">
        <header className="hidden lg:flex sticky top-0 z-30 items-center justify-between gap-4 h-16 px-8 border-b bg-card/80 backdrop-blur">
          <div className="min-w-0">
            <div className="text-xs text-muted-foreground">NotaFiscal ERP</div>
            <div className="text-sm font-semibold truncate">{current?.label ?? "Painel"}</div>
          </div>
          <Button asChild size="sm">
            <Link to="/notas/nova"><Plus className="h-4 w-4 mr-1.5" />Nova nota</Link>
          </Button>
        </header>
        <div className="flex-1 max-w-[1400px] w-full mx-auto p-4 sm:p-6 lg:p-8">{children}</div>
      </main>
    </div>
  );
}

function SidebarContent({
  isActive,
  onSignOut,
  onNavigate,
}: {
  isActive: (to: string) => boolean;
  onSignOut: () => void;
  onNavigate?: () => void;
}) {
  return (
    <>
      <div className="hidden lg:flex items-center gap-2 px-6 h-16 border-b border-sidebar-border">
        <div className="grid h-9 w-9 place-items-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground shadow-lg shadow-sidebar-primary/30">
          <FileText className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <div className="font-bold tracking-tight truncate">NotaFiscal</div>
          <div className="text-[11px] text-sidebar-foreground/60 -mt-0.5">ERP de devoluções</div>
        </div>
      </div>

      <nav className="flex-1 p-3 space-y-0.5 overflow-y-auto">
        <div className="px-3 py-2 text-[10px] uppercase tracking-wider text-sidebar-foreground/40 font-semibold">Operacional</div>
        {NAV.slice(0, 3).map((item) => (
          <NavLink key={item.to} item={item} active={isActive(item.to)} onNavigate={onNavigate} />
        ))}
        <div className="px-3 pt-4 pb-2 text-[10px] uppercase tracking-wider text-sidebar-foreground/40 font-semibold">Gestão</div>
        {NAV.slice(3).map((item) => (
          <NavLink key={item.to} item={item} active={isActive(item.to)} onNavigate={onNavigate} />
        ))}
      </nav>

      <div className="p-3 border-t border-sidebar-border">
        <Button
          onClick={onSignOut}
          variant="ghost"
          className="w-full justify-start text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
        >
          <LogOut className="h-4 w-4 mr-2" /> Sair
        </Button>
      </div>
    </>
  );
}

function NavLink({ item, active, onNavigate }: { item: NavItem; active: boolean; onNavigate?: () => void }) {
  const Icon = item.icon;
  return (
    <Link
      to={item.to}
      onClick={onNavigate}
      className={cn(
        "flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors",
        active
          ? "bg-sidebar-primary text-sidebar-primary-foreground shadow-md shadow-sidebar-primary/20"
          : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
      )}
    >
      <Icon className="h-4 w-4" />
      {item.label}
    </Link>
  );
}
