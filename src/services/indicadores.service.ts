import * as cargasService from "./cargas.service";
import * as devolucoesService from "./notas-devolucao.service";
import { media, temposCarga, MOTIVO_LABEL, type DevolucaoMotivo } from "@/lib/cargas";

export async function painel(desde: string, ate: string) {
  const [cargas, devolucoes, notasAbertas] = await Promise.all([
    cargasService.listar({ desde, ate }),
    devolucoesService.noPeriodo(desde, ate),
    devolucoesService.contarAbertas(),
  ]);
  const notas = await cargasService.notasPorCargas(cargas.map((c) => c.id));
  const agora = new Date().toISOString();
  const validas = cargas.filter((c) => c.status !== "cancelada");
  const tempos = validas.map((c) => ({ c, t: temposCarga(c, agora) }));
  const ativas = devolucoes.filter((d) => d.status_devolucao !== "cancelada");
  const cargasComDev = new Set(ativas.map((d) => d.carga_id).filter(Boolean));

  const fornecedores = new Set(validas.map((c) => c.fornecedor.trim().toLowerCase()));
  const finalizadas = validas.filter((c) => c.status === "finalizada");
  const semDivergencia = finalizadas.filter((c) => !cargasComDev.has(c.id)).length;

  const porDia = new Map<string, { dia: string; tratativa: number[]; conferencia: number[]; cargas: number }>();
  for (const { c, t } of tempos) {
    const dia = c.chegada_em.slice(0, 10);
    const e = porDia.get(dia) ?? { dia, tratativa: [], conferencia: [], cargas: 0 };
    e.cargas++;
    if (t.tratativaFiscal != null) e.tratativa.push(t.tratativaFiscal);
    if (t.conferencia != null) e.conferencia.push(t.conferencia);
    porDia.set(dia, e);
  }

  const cargaForn = new Map(cargas.map((c) => [c.id, c.fornecedor]));
  const ofensores = new Map<string, number>();
  const motivos = new Map<DevolucaoMotivo, number>();
  for (const d of ativas) {
    const f = (d.carga_id && cargaForn.get(d.carga_id)) || d.fornecedor || "—";
    ofensores.set(f, (ofensores.get(f) ?? 0) + 1);
    if (d.motivo_codigo) motivos.set(d.motivo_codigo, (motivos.get(d.motivo_codigo) ?? 0) + 1);
  }

  const agrupar = (key: (c: cargasService.Carga) => string | null) => {
    const m = new Map<string, number[]>();
    for (const { c, t } of tempos) {
      const k = key(c);
      if (!k || t.conferencia == null) continue;
      m.set(k, [...(m.get(k) ?? []), t.conferencia]);
    }
    return [...m.entries()].map(([nome, v]) => ({ nome, minutos: media(v) ?? 0, cargas: v.length })).sort((a, b) => b.minutos - a.minutos);
  };

  return {
    totalCargas: validas.length,
    fornecedoresRecebidos: fornecedores.size,
    totalNotas: notas.length,
    volumes: validas.reduce((s, c) => s + (c.volumes ?? 0), 0),
    mediaTratativa: media(tempos.map((x) => x.t.tratativaFiscal)),
    mediaConferencia: media(tempos.map((x) => x.t.conferencia)),
    mediaPatio: media(tempos.filter((x) => x.c.saida_em).map((x) => x.t.patio)),
    otif: finalizadas.length ? Math.round((semDivergencia / finalizadas.length) * 100) : null,
    valorRecusado: ativas.reduce((s, d) => s + (d.valor_nota ?? 0), 0),
    notasDevolucao: ativas.length,
    notasAbertas,
    canhotosPendentes: notas.filter((n) => n.canhoto_status === "pendente" && finalizadas.some((c) => c.id === n.carga_id)).length,
    porDia: [...porDia.values()]
      .sort((a, b) => a.dia.localeCompare(b.dia))
      .map((e) => ({ dia: e.dia.slice(8, 10) + "/" + e.dia.slice(5, 7), cargas: e.cargas, tratativa: media(e.tratativa) ?? 0, conferencia: media(e.conferencia) ?? 0 })),
    ofensores: [...ofensores.entries()].map(([nome, total]) => ({ nome, total })).sort((a, b) => b.total - a.total).slice(0, 8),
    motivos: [...motivos.entries()].map(([m, total]) => ({ nome: MOTIVO_LABEL[m] ?? m, total })).sort((a, b) => b.total - a.total),
    porVeiculo: agrupar((c) => c.tipo_veiculo),
    porConferente: agrupar((c) => c.conferente),
  };
}
