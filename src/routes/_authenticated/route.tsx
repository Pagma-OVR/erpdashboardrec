import { createFileRoute, Outlet } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/app-shell";
import { SyncJobProvider } from "@/contexts/sync-job-context";
import { SyncJobWidget } from "@/components/sync-job-widget";

// Tela de login desativada temporariamente: o app abre direto, sem exigir sessão.
export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    return { user: data.user ?? null };
  },
  component: () => (
    <SyncJobProvider>
      <AppShell>
        <Outlet />
      </AppShell>
      <SyncJobWidget />
    </SyncJobProvider>
  ),
});
