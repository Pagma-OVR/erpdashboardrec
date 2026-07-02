import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { NotaForm } from "@/components/nota-form";

export const Route = createFileRoute("/_authenticated/notas/nova")({
  head: () => ({
    meta: [
      { title: "Nova nota — NotaFiscal" },
      { name: "description", content: "Cadastre uma nova nota fiscal de devolução." },
    ],
  }),
  component: NovaNota,
});

function NovaNota() {
  const navigate = useNavigate();
  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <header>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Nova nota fiscal</h1>
        <p className="text-sm text-muted-foreground mt-1">Preencha os dados abaixo e anexe o arquivo da nota.</p>
      </header>
      <NotaForm mode="create" onSuccess={(id) => navigate({ to: "/notas/$id", params: { id } })} />
    </div>
  );
}
