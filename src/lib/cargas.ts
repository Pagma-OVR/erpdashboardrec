/** Regras puras das cargas de recebimento (sem acesso a dados). */
export type CargaStatus =
  | "aguardando_triagem"
  | "em_triagem"
  | "em_doca"
  | "em_conferencia"
  | "com_divergencia"
  | "finalizada"
  | "cancelada";

export const CARGA_STATUS_LABEL: Record<CargaStatus, string> = {
  aguardando_triagem: "Aguardando triagem",
  em_triagem: "Em triagem fiscal",
  em_doca: "Doca liberada",
  em_conferencia: "Em conferência",
  com_divergencia: "Com divergência",
  finalizada: "Finalizada",
  cancelada: "Cancelada",
};

export type CargaTempos = {
  chegada_em: string;
  triagem_inicio_em: string | null;
  liberacao_doca_em: string | null;
  conferencia_inicio_em: string | null;
  conferencia_fim_em: string | null;
  saida_em: string | null;
};

/** Transições permitidas e o horário que cada uma registra. */
export const TRANSICOES: Record<CargaStatus, CargaStatus[]> = {
  aguardando_triagem: ["em_triagem", "cancelada"],
  em_triagem: ["em_doca", "com_divergencia", "cancelada"],
  em_doca: ["em_conferencia", "cancelada"],
  em_conferencia: ["finalizada", "com_divergencia"],
  com_divergencia: ["em_doca", "em_conferencia", "finalizada", "cancelada"],
  finalizada: [],
  cancelada: [],
};

export function podeTransitar(de: CargaStatus, para: CargaStatus): boolean {
  return TRANSICOES[de].includes(para);
}

/** Campos de horário a gravar ao entrar em um status (só preenche os vazios). */
export function marcosParaStatus(
  para: CargaStatus,
  atual: CargaTempos,
  agora: string,
): Partial<CargaTempos> {
  const p: Partial<CargaTempos> = {};
  if (para === "em_triagem" && !atual.triagem_inicio_em) p.triagem_inicio_em = agora;
  if (para === "em_doca" && !atual.liberacao_doca_em) p.liberacao_doca_em = agora;
  if (para === "em_conferencia") {
    if (!atual.liberacao_doca_em) p.liberacao_doca_em = agora;
    if (!atual.conferencia_inicio_em) p.conferencia_inicio_em = agora;
  }
  if (para === "finalizada") {
    if (atual.conferencia_inicio_em && !atual.conferencia_fim_em) p.conferencia_fim_em = agora;
    if (!atual.saida_em) p.saida_em = agora;
  }
  if (para === "cancelada" && !atual.saida_em) p.saida_em = agora;
  return p;
}

function minutosEntre(a: string | null, b: string | null): number | null {
  if (!a || !b) return null;
  const d = (new Date(b).getTime() - new Date(a).getTime()) / 60000;
  return d >= 0 ? Math.round(d) : null;
}

/** Tempos em minutos; null quando a etapa não ocorreu. Etapas em andamento usam `agora`. */
export function temposCarga(c: CargaTempos, agora: string) {
  return {
    esperaTriagem: minutosEntre(c.chegada_em, c.triagem_inicio_em),
    tratativaFiscal: minutosEntre(c.chegada_em, c.liberacao_doca_em),
    conferencia: minutosEntre(c.conferencia_inicio_em, c.conferencia_fim_em),
    patio: minutosEntre(c.chegada_em, c.saida_em ?? agora),
  };
}

export function formatMinutos(m: number | null | undefined): string {
  if (m == null) return "—";
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h}h ${r}min` : `${h}h`;
}

export function media(valores: Array<number | null>): number | null {
  const v = valores.filter((x): x is number => x != null);
  if (!v.length) return null;
  return Math.round(v.reduce((s, x) => s + x, 0) / v.length);
}

/** Alerta de cor pelo tempo de pátio (minutos). */
export function nivelAlerta(minPatio: number | null): "ok" | "atencao" | "critico" {
  if (minPatio == null || minPatio < 60) return "ok";
  if (minPatio < 120) return "atencao";
  return "critico";
}

export type DevolucaoMotivo =
  | "pedido_inexistente"
  | "divergencia_preco"
  | "divergencia_fiscal"
  | "falta"
  | "sobra"
  | "avaria_transporte"
  | "validade"
  | "inversao_produto"
  | "outro";

export const MOTIVO_LABEL: Record<DevolucaoMotivo, string> = {
  pedido_inexistente: "Pedido inexistente / sem saldo",
  divergencia_preco: "Divergência de preço",
  divergencia_fiscal: "Divergência fiscal / imposto",
  falta: "Falta de mercadoria",
  sobra: "Sobra de mercadoria",
  avaria_transporte: "Avaria de transporte",
  validade: "Validade abaixo do acordado",
  inversao_produto: "Inversão de produto",
  outro: "Outro",
};

/** Motivos que exigem foto de evidência. */
export function exigeFoto(m: DevolucaoMotivo): boolean {
  return m === "avaria_transporte" || m === "validade";
}

export type CanhotoStatus = "pendente" | "retido_fisico" | "digitalizado" | "enviado_financeiro";
export const CANHOTO_LABEL: Record<CanhotoStatus, string> = {
  pendente: "Pendente",
  retido_fisico: "Retido físico",
  digitalizado: "Digitalizado",
  enviado_financeiro: "Enviado ao financeiro",
};

export const TIPOS_VEICULO = ["Carreta", "Truck", "Toco", "3/4", "VUC", "Van", "Utilitário"];
