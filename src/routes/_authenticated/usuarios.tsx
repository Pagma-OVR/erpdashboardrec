import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { User, Mail, Shield } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/usuarios")({
  head: () => ({ meta: [{ title: "Usuários — NotaFiscal ERP" }] }),
  component: UsuariosPage,
});

function UsuariosPage() {
  const [user, setUser] = useState<{ id: string; email: string | null; created_at: string } | null>(null);
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (data.user) setUser({ id: data.user.id, email: data.user.email ?? null, created_at: data.user.created_at });
    });
  }, []);

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Usuários</h1>
        <p className="text-sm text-muted-foreground mt-1">Perfil do usuário conectado e gestão de acessos.</p>
      </header>

      <div className="rounded-xl border bg-card p-6 shadow-sm">
        <h3 className="font-semibold text-sm mb-4">Meu perfil</h3>
        {!user ? <p className="text-sm text-muted-foreground">Carregando…</p> : (
          <div className="flex items-start gap-4">
            <div className="grid h-14 w-14 place-items-center rounded-xl bg-primary/10 text-primary shrink-0">
              <User className="h-6 w-6" />
            </div>
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex items-center gap-2 text-sm"><Mail className="h-4 w-4 text-muted-foreground" /> {user.email ?? "—"}</div>
              <div className="flex items-center gap-2 text-xs text-muted-foreground"><Shield className="h-3.5 w-3.5" /> ID: <code className="text-[11px]">{user.id.slice(0, 8)}…</code></div>
              <div className="text-xs text-muted-foreground">Conta criada em {new Date(user.created_at).toLocaleDateString("pt-BR")}</div>
            </div>
            <Button variant="outline" size="sm" onClick={() => supabase.auth.signOut()}>Sair</Button>
          </div>
        )}
      </div>

      <div className="rounded-xl border bg-card p-6 shadow-sm">
        <h3 className="font-semibold text-sm mb-2">Gestão de equipe</h3>
        <p className="text-sm text-muted-foreground">
          Nesta versão, cada usuário gerencia apenas as próprias notas fiscais (isolamento por conta).
          O módulo de convites e perfis por equipe (Recebimento, Qualidade, Fiscal) pode ser habilitado sob demanda.
        </p>
      </div>
    </div>
  );
}
