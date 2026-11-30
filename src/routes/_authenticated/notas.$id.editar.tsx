import { pageHead } from "@/lib/page-head";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { NotaForm } from "@/components/nota-form";
import type { Nota } from "@/lib/notas";

export const Route = createFileRoute("/_authenticated/notas/$id/editar")({
  head: () => pageHead("Editar nota", "Atualize os dados e o arquivo de uma nota fiscal de devolução no MamboDock."),
  component: EditarNota,
});

function EditarNota() {
  const { id } = Route.useParams();
  const navigate = useNavigate();

  const { data: nota, isLoading, error } = useQuery({
    queryKey: ["notas", id],
    queryFn: async () => {
      const { data, error } = await supabase.from("notas_fiscais").select("*").eq("id", id).maybeSingle();
      if (error) throw error;
      return data as Nota | null;
    },
  });

  if (isLoading) return <p className="text-muted-foreground">Carregando…</p>;
  if (error || !nota) {
    return (
      <div className="max-w-xl mx-auto text-center py-16">
        <p className="text-muted-foreground mb-4">Nota não encontrada.</p>
        <Button asChild variant="outline"><Link to="/notas"><ArrowLeft className="h-4 w-4 mr-2" />Voltar</Link></Button>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <Button asChild variant="ghost" size="sm" className="mb-2">
          <Link to="/notas/$id" params={{ id: nota.id }}><ArrowLeft className="h-4 w-4 mr-1.5" />Voltar</Link>
        </Button>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Editar nota fiscal</h1>
        <p className="text-sm text-muted-foreground mt-1">Atualize os dados e, se desejar, substitua o arquivo.</p>
      </div>
      <NotaForm mode="edit" initial={nota} onSuccess={(id) => navigate({ to: "/notas/$id", params: { id } })} />
    </div>
  );
}
