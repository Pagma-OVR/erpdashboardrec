import { auth, defineMcp } from "@lovable.dev/mcp-js";
import listCargas from "./tools/list-cargas";
import listNotas from "./tools/list-notas";

// Emissor OAuth deve ser o host direto do Supabase (não o proxy .lovable.cloud).
const projectRef = import.meta.env.VITE_SUPABASE_PROJECT_ID ?? "project-ref-unset";

export default defineMcp({
  name: "notafiscal-mcp",
  title: "NotaFiscal ERP",
  version: "0.1.0",
  instructions:
    "Ferramentas para o ERP NotaFiscal: listar cargas recebidas no pátio, e listar notas fiscais de devolução. Todas as chamadas operam como o usuário autenticado.",
  auth: auth.oauth.issuer({
    issuer: `https://${projectRef}.supabase.co/auth/v1`,
    acceptedAudiences: "authenticated",
  }),
  tools: [listCargas, listNotas],
});
