import { createFileRoute, redirect } from "@tanstack/react-router";

// Endereço antigo do Painel: agora tudo fica na tela Recebimento.
export const Route = createFileRoute("/_authenticated/dashboard")({
  beforeLoad: () => {
    throw redirect({ to: "/recebimento", replace: true });
  },
});
