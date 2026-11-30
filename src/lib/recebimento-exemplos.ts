import type { Carga } from "@/services/cargas.service";
import type { CargaStatus } from "@/lib/cargas";

export type PreviewDataMode = "real" | "example" | "stress" | "empty";
/** Visual fixtures are never sent to the database or mixed into operational data. */
export function cargasExemplo(agora: string, piorCaso: boolean): Carga[] {
  const when = (minutes: number) => new Date(new Date(agora).getTime() - minutes * 60000).toISOString();
  const rows: { fornecedor: string; placa: string; volumes: number; status: CargaStatus; minutes: number; doca?: string }[] = [
    { fornecedor: "Nestlé Brasil", placa: "NBR-4A21", volumes: 128, status: "aguardando_triagem", minutes: 18 },
    { fornecedor: "Hortifruti Fartura", placa: "HFR-2D80", volumes: 86, status: "aguardando_triagem", minutes: 32 },
    { fornecedor: "BRF · Sadia e Perdigão", placa: "BRF-1C93", volumes: 240, status: "em_triagem", minutes: 52 },
    { fornecedor: "Coca-Cola FEMSA", placa: "CCF-7B14", volumes: 480, status: "em_conferencia", minutes: 76, doca: "03" },
    { fornecedor: "Laticínios Vigor", placa: "VGR-6E42", volumes: 196, status: "em_doca", minutes: 48, doca: "01" },
    { fornecedor: "Distribuidora Santa Cecília", placa: "DSC-3F76", volumes: 64, status: "com_divergencia", minutes: 148, doca: "02" },
    { fornecedor: "JBS · Seara Alimentos", placa: "SEA-8H25", volumes: 320, status: "finalizada", minutes: 108, doca: "04" },
  ];
  return rows.map((r, i) => ({
    id: `visual-example-${i}`, criado_por: "visual-only", fornecedor_id: null,
    fornecedor: piorCaso && i % 2 === 0 ? "Distribuidora de Alimentos e Bebidas Santa Cecília do Vale LTDA · São Paulo 📦" : r.fornecedor,
    placa: piorCaso && i === 0 ? "ABC-1D23 / VEÍCULO-000000001" : r.placa,
    volumes: piorCaso ? 9999 : r.volumes, status: r.status, doca: r.doca ?? null,
    chegada_em: when(r.minutes), triagem_inicio_em: r.status !== "aguardando_triagem" ? when(r.minutes - 10) : null,
    liberacao_doca_em: r.doca ? when(r.minutes - 24) : null,
    conferencia_inicio_em: ["em_conferencia", "com_divergencia", "finalizada"].includes(r.status) ? when(r.minutes - 30) : null,
    conferencia_fim_em: r.status === "finalizada" ? when(12) : null,
    saida_em: r.status === "finalizada" ? when(8) : null,
    motorista: "Equipe de transporte", tipo_veiculo: "Truck", transportadora: "Frota própria", peso: null,
    observacoes: piorCaso ? "Contato: recebimento.fornecedores.santaceciliadovale@distribuidoraexemplo.com.br · NF 000000000123456789 · mercadoria refrigerada 🧊" : "Entrega para Mambo · Vila Leopoldina",
    conferente: r.doca ? "Equipe Mambo" : null, created_at: when(r.minutes), updated_at: when(2),
  }));
}
