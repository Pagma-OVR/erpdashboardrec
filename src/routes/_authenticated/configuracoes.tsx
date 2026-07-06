import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2, ListChecks, Tag } from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CATEGORIAS_PADRAO, MOTIVOS_PADRAO } from "@/lib/notas";
import type { Database } from "@/integrations/supabase/types";
type Cfg = Database["public"]["Tables"]["configuracoes_lista"]["Row"];

export const Route = createFileRoute("/_authenticated/configuracoes")({
  head: () => ({ meta: [{ title: "Configurações — NotaFiscal ERP" }] }),
  component: ConfiguracoesPage,
});

function ConfiguracoesPage() {
  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Configurações</h1>
        <p className="text-sm text-muted-foreground mt-1">Personalize listas e preferências do sistema.</p>
      </header>

      <div className="grid gap-5 lg:grid-cols-2">
        <ListaEditor tipo="motivo" titulo="Motivos de Devolução" icon={ListChecks} padroes={MOTIVOS_PADRAO} />
        <ListaEditor tipo="categoria" titulo="Categorias" icon={Tag} padroes={CATEGORIAS_PADRAO} />
      </div>

      <div className="rounded-xl border bg-card p-6 shadow-sm">
        <h3 className="font-semibold text-sm mb-2">Fluxo Operacional</h3>
        <p className="text-sm text-muted-foreground mb-4">
          As notas fiscais percorrem os seguintes status ao longo do processo de devolução:
        </p>
        <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 text-sm">
          {[
            "1. Cadastrada", "2. Em Conferência", "3. Em Análise",
            "4. Enviada ao Fornecedor", "5. Aguardando Retorno",
            "6. Finalizada / Cancelada",
          ].map((t) => (
            <li key={t} className="rounded-lg border bg-muted/30 px-3 py-2">{t}</li>
          ))}
        </ol>
      </div>
    </div>
  );
}

function ListaEditor({ tipo, titulo, icon: Icon, padroes }: {
  tipo: "motivo" | "categoria"; titulo: string; icon: React.ComponentType<{ className?: string }>; padroes: string[];
}) {
  const qc = useQueryClient();
  const [valor, setValor] = useState("");
  const { data = [] } = useQuery({
    queryKey: ["configuracoes-lista", tipo],
    queryFn: async () => {
      const { data } = await supabase.from("configuracoes_lista").select("*").eq("tipo", tipo).order("valor");
      return (data ?? []) as Cfg[];
    },
  });

  const adicionar = async () => {
    const v = valor.trim();
    if (!v) return;
    const { data: u } = await supabase.auth.getUser();
    const uid = u.user?.id;
    if (!uid) return;
    const { error } = await supabase.from("configuracoes_lista").insert({ tipo, valor: v, criado_por: uid });
    if (error) return toast.error(error.message);
    setValor("");
    qc.invalidateQueries({ queryKey: ["configuracoes-lista"] });
  };
  const excluir = async (id: string) => {
    const { error } = await supabase.from("configuracoes_lista").delete().eq("id", id);
    if (error) return toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["configuracoes-lista"] });
  };

  return (
    <div className="rounded-xl border bg-card p-5 shadow-sm">
      <div className="flex items-center gap-2 mb-4">
        <Icon className="h-4 w-4 text-primary" />
        <h3 className="font-semibold text-sm">{titulo}</h3>
      </div>
      <div className="flex gap-2 mb-4">
        <Input value={valor} onChange={(e) => setValor(e.target.value)} placeholder={`Novo ${tipo}…`} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), adicionar())} />
        <Button size="sm" onClick={adicionar}><Plus className="h-4 w-4" /></Button>
      </div>
      <div className="space-y-1.5">
        <div className="text-[11px] uppercase tracking-wide text-muted-foreground">Personalizados</div>
        {data.length === 0 ? <p className="text-xs text-muted-foreground py-2">Nenhum item adicionado ainda.</p>
        : data.map((c) => (
          <div key={c.id} className="flex items-center justify-between gap-2 rounded-md border bg-muted/20 px-3 py-1.5 text-sm">
            <span className="truncate">{c.valor}</span>
            <button onClick={() => excluir(c.id)} className="text-destructive hover:bg-destructive/10 p-1 rounded" aria-label="Excluir"><Trash2 className="h-3.5 w-3.5" /></button>
          </div>
        ))}
        <div className="text-[11px] uppercase tracking-wide text-muted-foreground mt-3">Padrão do sistema</div>
        <div className="flex flex-wrap gap-1.5">
          {padroes.map((p) => (
            <span key={p} className="text-xs rounded-md border bg-background px-2 py-1 text-muted-foreground">{p}</span>
          ))}
        </div>
      </div>
    </div>
  );
}
