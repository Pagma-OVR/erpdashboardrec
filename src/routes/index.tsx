import { pageHead } from "@/lib/page-head";
import { createFileRoute, redirect } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  head: () => pageHead("MamboDock · Recebimento e devoluções", "Central de recebimento logístico e notas de devolução dos Supermercados Mambo."),
  beforeLoad: () => {
    throw redirect({ to: "/recebimento" });
  },
});
