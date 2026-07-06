import * as XLSX from "xlsx";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import type { Nota } from "./notas";
import { formatDate, formatDateTime, formatMoney, statusInfo, prioridadeInfo } from "./notas";

export function exportToExcel(notas: Nota[], filename = "notas-fiscais") {
  const rows = notas.map((n) => ({
    Empresa: n.empresa ?? "",
    Filial: n.filial ?? "",
    Fornecedor: n.fornecedor,
    "Nº Nota": n.numero_nota ?? "",
    Série: n.serie ?? "",
    "Data Emissão": formatDate(n.data_emissao),
    "Valor (R$)": n.valor_nota ?? "",
    Pedido: n.pedido ?? "",
    Transportadora: n.transportadora ?? "",
    Motivo: n.motivo_devolucao,
    Categoria: n.categoria_devolucao ?? "",
    Status: statusInfo(n.status).label,
    Prioridade: prioridadeInfo(n.prioridade).label,
    Responsável: n.responsavel ?? "",
    Prazo: n.prazo ? formatDate(n.prazo) : "",
    "Data Cadastro": formatDateTime(n.data_cadastro),
  }));
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Notas Fiscais");
  XLSX.writeFile(wb, `${filename}-${new Date().toISOString().slice(0, 10)}.xlsx`);
}

export function exportToPDF(notas: Nota[], filename = "notas-fiscais") {
  const doc = new jsPDF({ orientation: "landscape" });
  doc.setFontSize(16);
  doc.text("Notas Fiscais de Devolução", 14, 15);
  doc.setFontSize(10);
  doc.setTextColor(120);
  doc.text(`Gerado em ${new Date().toLocaleString("pt-BR")} • ${notas.length} registros`, 14, 21);

  autoTable(doc, {
    startY: 26,
    head: [["Fornecedor", "Nº NF", "Emissão", "Valor", "Motivo", "Status", "Prioridade", "Responsável"]],
    body: notas.map((n) => [
      n.fornecedor,
      n.numero_nota ?? "—",
      formatDate(n.data_emissao),
      formatMoney(n.valor_nota),
      n.motivo_devolucao,
      statusInfo(n.status).label,
      prioridadeInfo(n.prioridade).label,
      n.responsavel ?? "—",
    ]),
    styles: { fontSize: 9, cellPadding: 3 },
    headStyles: { fillColor: [37, 99, 235], textColor: 255 },
    alternateRowStyles: { fillColor: [245, 247, 252] },
  });

  doc.save(`${filename}-${new Date().toISOString().slice(0, 10)}.pdf`);
}
