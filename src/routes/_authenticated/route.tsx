import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/app-shell";
import { SyncJobProvider } from "@/contexts/sync-job-context";
import { SyncJobWidget } from "@/components/sync-job-widget";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) throw redirect({ to: "/auth" });
    return { user: data.user };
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
