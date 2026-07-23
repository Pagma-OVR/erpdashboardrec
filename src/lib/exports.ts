import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import type { Nota } from "./notas";
import { formatDate, formatDateTime } from "./notas";
import {
  STATUS_LABEL,
  DESTINO_LABEL,
  ORIGEM_LABEL,
  diasEmAberto,
  diasUltimaMovimentacao,
  type Avaria,
} from "@/services/avarias.service";

export function exportAvariasToExcel(avarias: Avaria[]) {
  const rows = avarias.map((a) => ({
    "Data de Registro": formatDateTime(a.data_registro),
    Produto: a.produto,
    SKU: a.sku ?? "",
    EAN: a.ean ?? "",
    DUN: a.dun ?? "",
    Categoria: a.categoria ?? "",
    Fornecedor: a.fornecedor,
    "Qtd. Total": a.quantidade_total,
    "Qtd. Aproveitável": a.quantidade_aproveitavel,
    "Qtd. Descarte": a.quantidade_descarte,
    Origem: ORIGEM_LABEL[a.origem],
    "Destino Previsto": DESTINO_LABEL[a.destino_previsto],
    Status: STATUS_LABEL[a.status],
    Motivo: a.motivo ?? "",
    Responsável: a.responsavel ?? "",
    Observações: a.observacoes ?? "",
    "Dias em Aberto": diasEmAberto(a),
    "Dias desde Última Movimentação": diasUltimaMovimentacao(a),
    "Última Movimentação": formatDateTime(a.ultima_movimentacao),
    "Finalizada em": a.finalizada_em ? formatDateTime(a.finalizada_em) : "",
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  ws["!cols"] = [
    { wch: 18 }, { wch: 40 }, { wch: 14 }, { wch: 16 }, { wch: 16 }, { wch: 18 },
    { wch: 28 }, { wch: 12 }, { wch: 16 }, { wch: 14 }, { wch: 22 }, { wch: 24 },
    { wch: 20 }, { wch: 28 }, { wch: 20 }, { wch: 32 }, { wch: 14 }, { wch: 22 },
    { wch: 18 }, { wch: 18 },
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Troca e Avaria");
  XLSX.writeFile(wb, `troca-avaria-${new Date().toISOString().slice(0, 10)}.xlsx`);
}


export function exportToExcel(notas: Nota[]) {
  const rows = notas.map((n) => ({
    Fornecedor: n.fornecedor,
    "Número da Nota": n.numero_nota ?? "",
    "Data de Emissão": formatDate(n.data_emissao),
    "Motivo da Devolução": n.motivo_devolucao,
    Observações: n.observacoes ?? "",
    "Nome do Arquivo": n.nome_arquivo ?? "",
    "Data de Cadastro": formatDateTime(n.data_cadastro),
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  ws["!cols"] = [{ wch: 28 }, { wch: 16 }, { wch: 14 }, { wch: 30 }, { wch: 30 }, { wch: 24 }, { wch: 20 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Notas Fiscais");
  XLSX.writeFile(wb, `notas-fiscais-${new Date().toISOString().slice(0, 10)}.xlsx`);
}

export function exportToPDF(notas: Nota[]) {
  const doc = new jsPDF({ orientation: "landscape" });
  doc.setFontSize(16);
  doc.text("Notas Fiscais de Devolução", 14, 15);
  doc.setFontSize(10);
  doc.setTextColor(120);
  doc.text(`Gerado em ${new Date().toLocaleString("pt-BR")}`, 14, 21);

  autoTable(doc, {
    startY: 26,
    head: [["Fornecedor", "Nº Nota", "Emissão", "Motivo", "Arquivo", "Cadastro"]],
    body: notas.map((n) => [
      n.fornecedor,
      n.numero_nota ?? "—",
      formatDate(n.data_emissao),
      n.motivo_devolucao,
      n.nome_arquivo ?? "—",
      formatDateTime(n.data_cadastro),
    ]),
    styles: { fontSize: 9, cellPadding: 3 },
    headStyles: { fillColor: [59, 82, 165], textColor: 255 },
    alternateRowStyles: { fillColor: [245, 247, 252] },
  });

  doc.save(`notas-fiscais-${new Date().toISOString().slice(0, 10)}.pdf`);
}

import { supabase } from "@/integrations/supabase/client";

const BUCKET_NOTAS = "notas-fiscais";

async function blobToDataUrl(blob: Blob): Promise<string> {
  return await new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

/**
 * Baixa as imagens das notas selecionadas e gera um único PDF, uma imagem por página.
 * Retorna estatísticas do processamento.
 */
export async function exportNotasImagesToPDF(
  notas: Nota[],
  onProgress?: (done: number, total: number) => void,
): Promise<{ incluidas: number; ignoradasSemArquivo: number; ignoradasPDF: number; falhas: number }> {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 24;

  let incluidas = 0;
  let ignoradasSemArquivo = 0;
  let ignoradasPDF = 0;
  let falhas = 0;
  let first = true;

  for (let i = 0; i < notas.length; i++) {
    const n = notas[i];
    onProgress?.(i, notas.length);
    if (!n.arquivo_url) { ignoradasSemArquivo++; continue; }
    const nome = (n.nome_arquivo ?? "").toLowerCase();
    if (nome.endsWith(".pdf") || (!nome && n.arquivo_url.toLowerCase().endsWith(".pdf"))) {
      ignoradasPDF++;
      continue;
    }
    try {
      const { data, error } = await supabase.storage.from(BUCKET_NOTAS).download(n.arquivo_url);
      if (error || !data) throw error ?? new Error("sem dados");
      const dataUrl = await blobToDataUrl(data);
      const img = await loadImage(dataUrl);
      const availW = pageW - margin * 2;
      const availH = pageH - margin * 2 - 24;
      const ratio = Math.min(availW / img.width, availH / img.height);
      const w = img.width * ratio;
      const h = img.height * ratio;
      const x = (pageW - w) / 2;
      const y = margin + 24 + (availH - h) / 2;

      if (!first) doc.addPage();
      first = false;

      doc.setFontSize(10);
      doc.setTextColor(60);
      const header = `${n.fornecedor} — Nº ${n.numero_nota ?? "s/n"} — ${formatDate(n.data_emissao)}`;
      doc.text(header, margin, margin + 12);

      const fmt = dataUrl.startsWith("data:image/png") ? "PNG" : "JPEG";
      doc.addImage(dataUrl, fmt, x, y, w, h, undefined, "FAST");
      incluidas++;
    } catch {
      falhas++;
    }
  }

  onProgress?.(notas.length, notas.length);

  if (incluidas === 0) {
    return { incluidas, ignoradasSemArquivo, ignoradasPDF, falhas };
  }

  doc.save(`notas-imagens-${new Date().toISOString().slice(0, 10)}.pdf`);
  return { incluidas, ignoradasSemArquivo, ignoradasPDF, falhas };
}
