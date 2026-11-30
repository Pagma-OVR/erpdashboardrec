import { describe, it, expect } from "vitest";
import { podeAvancarDevolucao, marcoDevolucao, diasSemCredito, emAtraso, type MarcosDevolucao } from "@/lib/notas-devolucao";

const vazio: MarcosDevolucao = { emitida_em: null, enviada_em: null, creditada_em: null, concluida_em: null, cancelada_em: null };

describe("notas de devolução", () => {
  it("segue a ordem emitida → enviada → creditada → concluída", () => {
    expect(podeAvancarDevolucao("emitida", "enviada")).toBe(true);
    expect(podeAvancarDevolucao("emitida", "concluida")).toBe(false);
    expect(podeAvancarDevolucao("enviada", "creditada")).toBe(true);
  });
  it("concluída e cancelada não mudam mais", () => {
    expect(podeAvancarDevolucao("concluida", "emitida")).toBe(false);
    expect(podeAvancarDevolucao("cancelada", "emitida")).toBe(false);
  });
  it("depois de creditada não pode ser cancelada", () => {
    expect(podeAvancarDevolucao("creditada", "cancelada")).toBe(false);
  });
  it("grava o horário de cada passo sem sobrescrever", () => {
    expect(marcoDevolucao("enviada", vazio, "2026-01-02T00:00:00Z")).toEqual({ enviada_em: "2026-01-02T00:00:00Z" });
    expect(marcoDevolucao("enviada", { ...vazio, enviada_em: "2026-01-01T00:00:00Z" }, "2026-01-02T00:00:00Z")).toEqual({});
  });
  it("nota sem crédito há mais de 15 dias fica em atraso", () => {
    expect(diasSemCredito("enviada", "2026-01-01T00:00:00Z", "2026-01-17T00:00:00Z")).toBe(16);
    expect(emAtraso("enviada", "2026-01-01T00:00:00Z", "2026-01-17T00:00:00Z")).toBe(true);
    expect(emAtraso("enviada", "2026-01-01T00:00:00Z", "2026-01-15T00:00:00Z")).toBe(false);
    expect(emAtraso("creditada", "2026-01-01T00:00:00Z", "2026-03-01T00:00:00Z")).toBe(false);
  });
});
