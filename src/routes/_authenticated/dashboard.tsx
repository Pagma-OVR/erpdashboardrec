import { pageHead } from "@/lib/page-head";
import { createFileRoute, redirect } from "@tanstack/react-router";

// Endereço antigo do Painel: agora tudo fica na tela Recebimento.
export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => pageHead("Painel de recebimento", "Acesse o quadro de cargas, os indicadores e as devoluções do MamboDock."),
  beforeLoad: () => {
    throw redirect({ to: "/recebimento", replace: true });
  },
});
