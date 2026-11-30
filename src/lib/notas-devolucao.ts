/** Regras puras do ciclo de vida das notas de devolução (sem acesso a dados). */
export type StatusDevolucao = "rascunho" | "emitida" | "enviada" | "creditada" | "concluida" | "cancelada";

export const STATUS_DEVOLUCAO_LABEL: Record<StatusDevolucao, string> = {
  rascunho: "Rascunho",
  emitida: "Emitida",
  enviada: "Enviada ao fornecedor",
  creditada: "Coletada / creditada",
  concluida: "Concluída",
  cancelada: "Cancelada",
};

export const STATUS_DEVOLUCAO_ORDEM: StatusDevolucao[] = ["rascunho", "emitida", "enviada", "creditada", "concluida"];

export const TRANSICOES_DEVOLUCAO: Record<StatusDevolucao, StatusDevolucao[]> = {
  rascunho: ["emitida", "cancelada"],
  emitida: ["enviada", "cancelada"],
  enviada: ["creditada", "cancelada"],
  creditada: ["concluida"],
  concluida: [],
  cancelada: [],
};

export const ACAO_DEVOLUCAO_LABEL: Record<StatusDevolucao, string> = {
  rascunho: "Voltar a rascunho",
  emitida: "Marcar como emitida",
  enviada: "Enviar ao fornecedor",
  creditada: "Confirmar coleta / crédito",
  concluida: "Concluir",
  cancelada: "Cancelar nota",
};

export function podeAvancarDevolucao(de: StatusDevolucao, para: StatusDevolucao): boolean {
  return TRANSICOES_DEVOLUCAO[de].includes(para);
}

export type MarcosDevolucao = {
  emitida_em: string | null;
  enviada_em: string | null;
  creditada_em: string | null;
  concluida_em: string | null;
  cancelada_em: string | null;
};

const CAMPO: Partial<Record<StatusDevolucao, keyof MarcosDevolucao>> = {
  emitida: "emitida_em",
  enviada: "enviada_em",
  creditada: "creditada_em",
  concluida: "concluida_em",
  cancelada: "cancelada_em",
};

/** Horário a gravar ao entrar em um status (não sobrescreve um já gravado). */
export function marcoDevolucao(para: StatusDevolucao, atual: MarcosDevolucao, agora: string): Partial<MarcosDevolucao> {
  const c = CAMPO[para];
  if (!c || atual[c]) return {};
  return { [c]: agora };
}

export function statusAberto(s: StatusDevolucao): boolean {
  return s !== "concluida" && s !== "cancelada";
}

/** Dias sem crédito a partir dos quais a nota fica em atraso. */
export const DIAS_ALERTA_CREDITO = 15;

/** Dias desde a emissão para notas ainda sem crédito; null quando já creditada/encerrada. */
export function diasSemCredito(s: StatusDevolucao, emitidaEm: string | null, agora: string): number | null {
  if (!emitidaEm || s === "rascunho" || s === "creditada" || !statusAberto(s)) return null;
  return Math.max(0, Math.floor((new Date(agora).getTime() - new Date(emitidaEm).getTime()) / 86400000));
}

export function emAtraso(s: StatusDevolucao, emitidaEm: string | null, agora: string): boolean {
  const d = diasSemCredito(s, emitidaEm, agora);
  return d != null && d > DIAS_ALERTA_CREDITO;
}
