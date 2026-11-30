import { describe, it, expect } from "vitest";
import { podeTransitar, marcosParaStatus, temposCarga, exigeFoto, type CargaTempos } from "@/lib/cargas";

const base: CargaTempos = {
  chegada_em: "2026-01-01T08:00:00Z",
  triagem_inicio_em: null,
  liberacao_doca_em: null,
  conferencia_inicio_em: null,
  conferencia_fim_em: null,
  saida_em: null,
};

describe("cargas", () => {
  it("não permite pular a triagem fiscal", () => {
    expect(podeTransitar("aguardando_triagem", "em_conferencia")).toBe(false);
    expect(podeTransitar("em_triagem", "em_doca")).toBe(true);
  });
  it("carga finalizada não muda mais de etapa", () => {
    expect(podeTransitar("finalizada", "em_doca")).toBe(false);
  });
  it("tratativa fiscal vai da chegada até a liberação da doca", () => {
    const t = temposCarga({ ...base, liberacao_doca_em: "2026-01-01T08:45:00Z" }, "2026-01-01T10:00:00Z");
    expect(t.tratativaFiscal).toBe(45);
  });
  it("tempo de conferência vai do início ao fim da conferência", () => {
    const t = temposCarga(
      { ...base, conferencia_inicio_em: "2026-01-01T09:00:00Z", conferencia_fim_em: "2026-01-01T09:30:00Z" },
      "2026-01-01T10:00:00Z",
    );
    expect(t.conferencia).toBe(30);
  });
  it("finalizar registra fim da conferência e saída", () => {
    const m = marcosParaStatus("finalizada", { ...base, conferencia_inicio_em: "2026-01-01T09:00:00Z" }, "X");
    expect(m).toEqual({ conferencia_fim_em: "X", saida_em: "X" });
  });
  it("avaria e validade exigem foto", () => {
    expect(exigeFoto("avaria_transporte")).toBe(true);
    expect(exigeFoto("falta")).toBe(false);
  });
});
