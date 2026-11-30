import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { FileText, Loader2, KeyRound } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/reset-password")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "Redefinir senha — NotaFiscal" },
      { name: "description", content: "Defina uma nova senha de acesso à sua conta NotaFiscal." },
      { property: "og:title", content: "Redefinir senha — NotaFiscal" },
      { property: "og:description", content: "Defina uma nova senha de acesso à sua conta NotaFiscal." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const navigate = useNavigate();
  const [pronto, setPronto] = useState(false);
  const [senha, setSenha] = useState("");
  const [confirmar, setConfirmar] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY" || session) setPronto(true);
    });
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) setPronto(true);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (senha.length < 6) {
      toast.error("A senha deve ter pelo menos 6 caracteres");
      return;
    }
    if (senha !== confirmar) {
      toast.error("A confirmação não confere");
      return;
    }
    setLoading(true);
    const { error } = await supabase.auth.updateUser({ password: senha });
    setLoading(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    toast.success("Senha redefinida com sucesso");
    navigate({ to: "/recebimento", replace: true });
  };

  return (
    <div className="min-h-screen w-full bg-gradient-to-br from-background via-accent/30 to-secondary flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <Link to="/" className="flex items-center justify-center gap-2 mb-8">
          <div className="grid h-11 w-11 place-items-center rounded-xl bg-primary text-primary-foreground shadow-lg shadow-primary/30">
            <FileText className="h-6 w-6" />
          </div>
          <span className="text-2xl font-bold tracking-tight">NotaFiscal</span>
        </Link>

        <div className="rounded-2xl border bg-card shadow-xl p-6 sm:p-8 space-y-6">
          <div className="text-center">
            <div className="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-xl bg-primary/10 text-primary">
              <KeyRound className="h-5 w-5" />
            </div>
            <h1 className="text-2xl font-bold">Redefinir senha</h1>
            <p className="text-sm text-muted-foreground mt-1">
              {pronto
                ? "Escolha uma nova senha para sua conta."
                : "Abra esta página pelo link enviado ao seu e-mail para continuar."}
            </p>
          </div>

          <form onSubmit={onSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="r-pass">Nova senha</Label>
              <Input
                id="r-pass"
                type="password"
                value={senha}
                onChange={(e) => setSenha(e.target.value)}
                placeholder="Mínimo 6 caracteres"
                autoComplete="new-password"
                disabled={!pronto}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="r-conf">Confirmar nova senha</Label>
              <Input
                id="r-conf"
                type="password"
                value={confirmar}
                onChange={(e) => setConfirmar(e.target.value)}
                autoComplete="new-password"
                disabled={!pronto}
                required
              />
            </div>
            <Button type="submit" className="w-full" size="lg" disabled={loading || !pronto}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Salvar nova senha"}
            </Button>
          </form>

          <p className="text-center text-sm">
            <Link to="/auth" className="text-primary hover:underline">
              Voltar para o login
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
