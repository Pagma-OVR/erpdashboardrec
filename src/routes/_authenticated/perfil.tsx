import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Loader2, UserCog, KeyRound, Mail } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/_authenticated/perfil")({
  head: () => ({
    meta: [
      { title: "Minha Conta — NotaFiscal" },
      { name: "description", content: "Gerencie sua conta e altere sua senha." },
    ],
  }),
  component: PerfilPage,
});

function PerfilPage() {
  const [email, setEmail] = useState("");
  const [current, setCurrent] = useState("");
  const [novaSenha, setNovaSenha] = useState("");
  const [confirmar, setConfirmar] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setEmail(data.user?.email ?? "");
    });
  }, []);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (novaSenha.length < 6) {
      toast.error("A nova senha deve ter ao menos 6 caracteres");
      return;
    }
    if (novaSenha !== confirmar) {
      toast.error("A confirmação não confere");
      return;
    }
    setLoading(true);
    try {
      // Reautentica com a senha atual para validar
      const { error: signErr } = await supabase.auth.signInWithPassword({
        email,
        password: current,
      });
      if (signErr) {
        toast.error("Senha atual incorreta");
        return;
      }
      const { error } = await supabase.auth.updateUser({ password: novaSenha });
      if (error) {
        toast.error(error.message);
        return;
      }
      toast.success("Senha alterada com sucesso");
      setCurrent("");
      setNovaSenha("");
      setConfirmar("");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2">
          <UserCog className="h-7 w-7 text-primary" /> Minha Conta
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Visualize seus dados e altere sua senha de acesso.
        </p>
      </div>

      <div className="rounded-xl border bg-card p-5 sm:p-6 shadow-sm space-y-3">
        <div className="text-xs uppercase font-medium text-muted-foreground">
          Dados da conta
        </div>
        <div className="flex items-center gap-3">
          <div className="grid h-10 w-10 place-items-center rounded-lg bg-primary/10 text-primary">
            <Mail className="h-5 w-5" />
          </div>
          <div>
            <div className="text-xs text-muted-foreground">E-mail</div>
            <div className="font-medium">{email || "—"}</div>
          </div>
        </div>
      </div>

      <form
        onSubmit={onSubmit}
        className="rounded-xl border bg-card p-5 sm:p-6 shadow-sm space-y-4"
      >
        <div className="flex items-center gap-2">
          <KeyRound className="h-5 w-5 text-primary" />
          <h2 className="text-lg font-semibold">Alterar senha</h2>
        </div>
        <div className="space-y-2">
          <Label htmlFor="p-cur">Senha atual</Label>
          <Input
            id="p-cur"
            type="password"
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
            autoComplete="current-password"
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="p-new">Nova senha</Label>
          <Input
            id="p-new"
            type="password"
            value={novaSenha}
            onChange={(e) => setNovaSenha(e.target.value)}
            autoComplete="new-password"
            placeholder="Mínimo 6 caracteres"
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="p-conf">Confirmar nova senha</Label>
          <Input
            id="p-conf"
            type="password"
            value={confirmar}
            onChange={(e) => setConfirmar(e.target.value)}
            autoComplete="new-password"
            required
          />
        </div>
        <div className="flex justify-end pt-2 border-t">
          <Button type="submit" disabled={loading}>
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" /> Alterando…
              </>
            ) : (
              "Alterar senha"
            )}
          </Button>
        </div>
      </form>
    </div>
  );
}
