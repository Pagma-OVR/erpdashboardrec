import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { criar } from "@/services/paletes.service";

export const Route = createFileRoute("/_authenticated/paletes/novo")({
  head: () => ({ meta: [{ title: "Novo palete — Troca e Avaria" }] }),
  component: NovoPaletePage,
});

function NovoPaletePage() {
  const navigate = useNavigate();
  const startedRef = useRef(false);
  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    (async () => {
      try {
        const { data } = await supabase.auth.getUser();
        const userId = data.user?.id;
        if (!userId) throw new Error("Sessão expirada");
        const responsavel =
          (data.user?.user_metadata as { nome?: string } | null)?.nome ??
          data.user?.email ??
          null;
        const p = await criar({ criado_por: userId, responsavel });
        navigate({ to: "/paletes/$id", params: { id: p.id }, replace: true });
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Erro ao criar palete");
        navigate({ to: "/paletes", replace: true });
      }
    })();
  }, [navigate]);

  return (
    <div className="min-h-[40vh] flex flex-col items-center justify-center text-muted-foreground">
      <Loader2 className="h-6 w-6 animate-spin mb-3" />
      <p className="text-sm">Criando novo palete…</p>
    </div>
  );
}
