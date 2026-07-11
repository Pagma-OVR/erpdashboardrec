import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, RefreshCcw, Loader2, Package, FileSpreadsheet, FileText, Cloud, Database } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import {
  executarSync,
  listarSyncs,
  fonteBaseNotas,
  fonteExcelStub,
  fonteCsvStub,
  fonteApiStub,
  fonteErpStub,
  type ProdutoOrigemSync,
} from "@/services/catalogo.service";

export const Route = createFileRoute("/_authenticated/catalogo/sincronizar")({
  head: () => ({ meta: [{ title: "Sincronizar Catálogo" }] }),
  component: SincronizarPage,
});

const TIPO_LABEL: Record<ProdutoOrigemSync["tipo"], string> = {
  notas: "Base de notas",
  excel: "Excel",
  csv: "CSV",
  api: "API",
  erp: "ERP",
  manual: "Manual",
};

function SincronizarPage() {
  const qc = useQueryClient();
  const [running, setRunning] = useState<string | null>(null);

  const { data: syncs = [] } = useQuery<ProdutoOrigemSync[]>({
    queryKey: ["catalogo", "syncs"],
    queryFn: listarSyncs,
  });

  const run = async (nome: string, factory: () => ReturnType<typeof fonteBaseNotas>) => {
    setRunning(nome);
    try {
      const { data: userData } = await supabase.auth.getUser();
      const userId = userData.user?.id;
      if (!userId) throw new Error("Sessão expirada");
      const res = await executarSync({ userId, fonte: factory() });
      toast.success(`${res.total_novos} novos, ${res.total_atualizados} atualizados`);
      qc.invalidateQueries({ queryKey: ["catalogo"] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Erro na sincronização");
    } finally {
      setRunning(null);
    }
  };

  const fontes = [
    { nome: "notas", label: "Base de notas fiscais", icon: FileText, factory: () => fonteBaseNotas(""), disponivel: true },
    { nome: "excel", label: "Importar Excel", icon: FileSpreadsheet, factory: fonteExcelStub, disponivel: false },
    { nome: "csv", label: "Importar CSV", icon: FileText, factory: fonteCsvStub, disponivel: false },
    { nome: "api", label: "API externa", icon: Cloud, factory: fonteApiStub, disponivel: false },
    { nome: "erp", label: "ERP", icon: Database, factory: fonteErpStub, disponivel: false },
  ];

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <Button asChild variant="ghost" size="sm" className="mb-2">
          <Link to="/catalogo"><ArrowLeft className="h-4 w-4 mr-1" /> Voltar</Link>
        </Button>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2">
          <RefreshCcw className="h-7 w-7 text-primary" /> Sincronizar catálogo
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Origens de dados podem ser adicionadas sem alterar os módulos que consomem o catálogo.
        </p>
      </div>

      <div className="rounded-xl border bg-card p-4 sm:p-5 shadow-sm">
        <h2 className="font-semibold mb-3 flex items-center gap-2"><Package className="h-4 w-4" /> Origens disponíveis</h2>
        <ul className="divide-y">
          {fontes.map((f) => {
            const Icon = f.icon;
            return (
              <li key={f.nome} className="py-3 flex items-center gap-3">
                <Icon className="h-5 w-5 text-muted-foreground shrink-0" />
                <div className="flex-1">
                  <div className="text-sm font-medium">{f.label}</div>
                  {!f.disponivel && <div className="text-xs text-muted-foreground">Em preparação — arquitetura pronta para receber este conector</div>}
                </div>
                <Button size="sm" variant="outline" disabled={!f.disponivel || running === f.nome} onClick={() => run(f.nome, f.factory)}>
                  {running === f.nome ? <Loader2 className="h-4 w-4 animate-spin" /> : "Executar"}
                </Button>
              </li>
            );
          })}
        </ul>
      </div>

      <div className="rounded-xl border bg-card p-4 sm:p-5 shadow-sm">
        <h2 className="font-semibold mb-3">Histórico de sincronizações</h2>
        {syncs.length === 0 ? (
          <p className="text-sm text-muted-foreground py-3">Nenhuma sincronização executada ainda.</p>
        ) : (
          <ul className="divide-y">
            {syncs.map((s) => (
              <li key={s.id} className="py-2.5 flex items-center gap-3">
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium">{TIPO_LABEL[s.tipo]}</div>
                  <div className="text-xs text-muted-foreground truncate">{s.descricao}</div>
                </div>
                <div className="text-right text-xs">
                  <div className="tabular-nums">{s.total_novos} novos · {s.total_atualizados} atualizados</div>
                  <div className="text-muted-foreground">{new Date(s.executado_em).toLocaleString("pt-BR")}</div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
