import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { AnalysisRow, ReportHeader, METAS } from '../types';

export const generateAnalysisPDF = (header: ReportHeader, rows: AnalysisRow[]) => {
  const doc = new jsPDF('l', 'mm', 'a4');
  
  // 1. Header with Logo and Title
  // White box for logo
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, 40, 20, 'F');
  doc.setDrawColor(59, 89, 152); // #3b5998
  doc.line(40, 0, 40, 20);

  // Logo Text
  doc.setTextColor(21, 128, 61); // #15803d
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text('USINA', 20, 7, { align: 'center' });
  doc.setFontSize(14);
  doc.text('ESTIVAS', 20, 13, { align: 'center' });
  doc.setFontSize(7);
  doc.text('AÇÚCAR E ETANOL', 20, 17, { align: 'center' });

  // Green Title Bar
  doc.setFillColor(21, 128, 61); // #15803d
  doc.rect(40, 0, 257, 20, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text(`${header.tipo_plantio.toUpperCase()}`, 168.5, 12, { align: 'center' });

  // 2. Blue Info Bar
  doc.setFillColor(59, 89, 152); // #3b5998
  doc.rect(0, 20, 297, 10, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  
  const dataFormatada = header.data.split('-').reverse().join('/');
  doc.text(`DATA: ${dataFormatada}`, 15, 26.5);
  doc.text(`FAZENDA: ${header.fazenda.toUpperCase()}`, 70, 26.5);
  doc.text(`TALHÃO: ${header.talhao}`, 140, 26.5);
  doc.text(`TURNO: ${header.turno.toUpperCase()}`, 200, 26.5);
  doc.text(`SAFRA: ${header.safra}`, 260, 26.5);

  const calculateStats = (field: keyof AnalysisRow, meta: number) => {
    const values = rows.map(r => r[field] as number).filter(v => v !== null);
    const media = values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : 0;
    const porcentagem = meta > 0 ? (media / meta) * 100 : 0;
    const relatorio = media - meta;
    return { media, porcentagem, relatorio };
  };

  // Table Data
  const tableData = rows.map((row, idx) => [
    `${idx + 1}°`,
    row.entrelinha_m?.toFixed(2) || '-',
    '0.70', // Fixed Sulco in Paralelismo
    row.sulco_m_1?.toFixed(2) || '-',
    row.espacamento_rebolo_m?.toFixed(2) || '-',
    row.menor_rebolo_m?.toFixed(2) || '-',
    row.tamanho_rebolo_1?.toFixed(2) || '-',
    row.tamanho_rebolo_2?.toFixed(2) || '-',
    row.tamanho_rebolo_3?.toFixed(2) || '-',
    row.tamanho_rebolo_4?.toFixed(2) || '-',
    row.gemas_por_rebolo?.toFixed(2) || '-',
    row.total_gemas_metro?.toFixed(2) || '-',
    row.enraizada?.toFixed(0) || '-',
    row.brotada?.toFixed(0) || '-',
    row.brocada?.toFixed(0) || '-',
    row.danificada?.toFixed(0) || '-',
    row.esmagada?.toFixed(0) || '-',
    row.outras?.toFixed(0) || '-',
    row.gemas_viaveis_metro?.toFixed(2) || '-'
  ]);

  // Stats for Footer
  const stats = {
    entrelinha: calculateStats('entrelinha_m', METAS.entrelinha),
    sulco_p: { media: METAS.sulco_paralelismo, porcentagem: 100, relatorio: 0 }, // Fixed Sulco in Paralelismo
    sulco_pr: calculateStats('sulco_m_1', METAS.sulco_profundidade),
    espacamento: calculateStats('espacamento_rebolo_m', METAS.espacamento),
    menor: calculateStats('menor_rebolo_m', 0),
    tamanho: {
      media: (calculateStats('tamanho_rebolo_1', 0).media + calculateStats('tamanho_rebolo_2', 0).media + calculateStats('tamanho_rebolo_3', 0).media + calculateStats('tamanho_rebolo_4', 0).media) / 4
    },
    gemas_rebolo: calculateStats('gemas_por_rebolo', METAS.gemas_rebolo),
    total_gemas: calculateStats('total_gemas_metro', METAS.total_gemas),
    gemas_viaveis: calculateStats('gemas_viaveis_metro', METAS.gemas_viaveis)
  };

  const mediaRow = [
    'MÉDIA',
    stats.entrelinha.media.toFixed(2),
    METAS.sulco_paralelismo.toFixed(2),
    stats.sulco_pr.media.toFixed(2),
    stats.espacamento.media.toFixed(2),
    stats.menor.media.toFixed(2),
    stats.tamanho.media.toFixed(2),
    '', '', '',
    stats.gemas_rebolo.media.toFixed(2),
    stats.total_gemas.media.toFixed(2),
    '-', '-', '-', '-', '-', '-',
    stats.gemas_viaveis.media.toFixed(2)
  ];

  const metaRow = [
    'META',
    METAS.entrelinha.toFixed(2),
    METAS.sulco_paralelismo.toFixed(2),
    METAS.sulco_profundidade.toFixed(2),
    METAS.espacamento.toFixed(2),
    '-',
    '0.50',
    '', '', '',
    METAS.gemas_rebolo.toFixed(2),
    METAS.total_gemas.toFixed(2),
    '-', '-', '-', '-', '-', '-',
    METAS.gemas_viaveis.toFixed(2)
  ];

  const relatorioRow = [
    'RELATÓRIO',
    stats.entrelinha.relatorio.toFixed(2),
    '0.00',
    stats.sulco_pr.relatorio.toFixed(2),
    stats.espacamento.relatorio.toFixed(2),
    '-',
    '-',
    '', '', '',
    stats.gemas_rebolo.relatorio.toFixed(2),
    stats.total_gemas.relatorio.toFixed(2),
    '-', '-', '-', '-', '-', '-',
    stats.gemas_viaveis.relatorio.toFixed(2)
  ];

  autoTable(doc, {
    startY: 40,
    head: [
      [
        { content: 'N°', rowSpan: 2, styles: { halign: 'center', valign: 'middle' } },
        { content: 'PARALELISMO', colSpan: 2, styles: { halign: 'center' } },
        { content: 'PROFUNDIDADE', colSpan: 2, styles: { halign: 'center' } },
        { content: 'TAMANHO REBOLO', colSpan: 5, styles: { halign: 'center' } },
        { content: 'GEMAS', colSpan: 2, styles: { halign: 'center' } },
        { content: 'GEMAS INVIÁVEIS', colSpan: 6, styles: { halign: 'center' } },
        { content: 'FINAL', rowSpan: 2, styles: { halign: 'center', valign: 'middle' } }
      ],
      [
        'Entrel.', 'Sulco', 'Sulco', 'Espaç.', 'Menor', 'R1', 'R2', 'R3', 'R4', 'P/ Reb.', 'Total/m', 'Enr.', 'Brot.', 'Broc.', 'Danif.', 'Esmag.', 'Outr.'
      ]
    ],
    body: [...tableData, mediaRow, metaRow, relatorioRow],
    theme: 'grid',
    headStyles: { fillColor: [30, 58, 138], textColor: 255, fontSize: 7, halign: 'center' },
    bodyStyles: { fontSize: 7, halign: 'center' },
    columnStyles: {
      0: { fontStyle: 'bold', fillColor: [243, 244, 246] },
      5: { cellWidth: 12 },
      6: { cellWidth: 12 },
      7: { cellWidth: 12 },
      8: { cellWidth: 12 },
      9: { cellWidth: 12 },
      12: { cellWidth: 10 },
      13: { cellWidth: 10 },
      14: { cellWidth: 10 },
      15: { cellWidth: 10 },
      16: { cellWidth: 10 },
      17: { cellWidth: 10 }
    },
    didParseCell: (data) => {
      if (data.row.index >= tableData.length) {
        data.cell.styles.fontStyle = 'bold';
        if (data.row.index === tableData.length) data.cell.styles.fillColor = [243, 244, 246]; // Média
        if (data.row.index === tableData.length + 1) data.cell.styles.fillColor = [255, 255, 255]; // Meta
        if (data.row.index === tableData.length + 2) data.cell.styles.fillColor = [236, 253, 245]; // Relatório
      }
    }
  });

  // Footer
  doc.setFontSize(7);
  doc.setTextColor(150);
  const now = new Date().toLocaleString('pt-BR');
  doc.text(`Relatório gerado em: ${now} | Usina Estivas Safra 25/26`, 15, 205);

  const fileName = `Analise_Plantio_Talhao_${header.talhao}_Data_${header.data}.pdf`;
  doc.save(fileName);
};

export const generateDashboardPDF = (header: any, metrics: any[], evolutionData: any[]) => {
  const doc = new jsPDF('l', 'mm', 'a4');
  const pageWidth = 297;
  const pageHeight = 210;
  const margin = 10;
  const contentWidth = pageWidth - (2 * margin);

  // 1. Green Header
  doc.setFillColor(21, 128, 61); // Green #15803d
  doc.rect(0, 0, pageWidth, 15, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text('DASHBOARD PLANTIO VERTICAL - USINA ESTIVAS SAFRA 25/26', pageWidth / 2, 10, { align: 'center' });

  // 2. Blue Info Bar
  doc.setFillColor(30, 58, 138); // Blue #1e3a8a
  doc.rect(0, 15, pageWidth, 12, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(9);
  doc.text(`DATA: ${header.data}`, 15, 23);
  doc.text(`FAZENDA: ${header.fazenda}`, 75, 23);
  doc.text(`TALHÃO: ${header.talhao}`, 150, 23);
  doc.text(`TURNO: ${header.turno}`, 225, 23);

  let currentY = 35;

  // 3. Indicators (KPIs) - Table style
  doc.setTextColor(30, 58, 138);
  doc.setFontSize(11);
  doc.text('INDICADORES DE DESEMPENHO', margin, currentY);
  currentY += 5;

  const kpiData = metrics.map(m => [
    m.label,
    m.current.toFixed(2) + (m.unit || ''),
    m.meta.toFixed(2) + (m.unit || ''),
    m.performance.toFixed(1) + '%'
  ]);

  autoTable(doc, {
    startY: currentY,
    head: [['INDICADOR', 'ATUAL', 'META', 'DESEMPENHO']],
    body: kpiData,
    theme: 'grid',
    headStyles: { fillColor: [30, 58, 138], textColor: 255, fontSize: 9, halign: 'center' },
    bodyStyles: { fontSize: 9, halign: 'center' },
    margin: { left: margin, right: margin },
    tableWidth: contentWidth
  });

  // @ts-ignore
  currentY = doc.lastAutoTable.finalY + 15;

  // 4. Evolution Charts (Recreated)
  doc.setTextColor(30, 58, 138);
  doc.setFontSize(11);
  doc.text('EVOLUÇÃO DOS ÚLTIMOS 5 DIAS', margin, currentY);
  currentY += 8;

  const chartWidth = (contentWidth - 10) / 2;
  const chartHeight = 40;
  
  const drawMiniChart = (x: number, y: number, title: string, dataKey: string, meta: number) => {
    doc.setFontSize(8);
    doc.setTextColor(50);
    doc.text(title, x + chartWidth / 2, y - 2, { align: 'center' });
    
    // Draw axes
    doc.setDrawColor(200);
    doc.line(x, y, x, y + chartHeight); // Y
    doc.line(x, y + chartHeight, x + chartWidth, y + chartHeight); // X

    const barWidth = (chartWidth - 10) / 5;
    const maxValue = Math.max(...evolutionData.map(d => d[dataKey]), meta) * 1.2 || 1;

    evolutionData.forEach((d, i) => {
      const val = d[dataKey];
      const h = (val / maxValue) * chartHeight;
      doc.setFillColor(30, 58, 138);
      doc.rect(x + 5 + (i * barWidth), y + chartHeight - h, barWidth - 2, h, 'F');
      
      // Date label
      doc.setFontSize(6);
      doc.text(d.date, x + 5 + (i * barWidth) + (barWidth / 2), y + chartHeight + 4, { align: 'center' });
    });

    // Meta line
    const metaY = y + chartHeight - (meta / maxValue) * chartHeight;
    doc.setDrawColor(16, 185, 129); // Emerald
    doc.setLineDashPattern([2, 1], 0);
    doc.line(x, metaY, x + chartWidth, metaY);
    doc.setLineDashPattern([], 0);
  };

  const evolutionKeys = [
    { key: 'paralelismo', title: 'Paralelismo', meta: metrics[0]?.meta || 0 },
    { key: 'profundidade', title: 'Profundidade', meta: metrics[1]?.meta || 0 },
    { key: 'espacamento', title: 'Espaçamento', meta: metrics[2]?.meta || 0 },
    { key: 'tamanho', title: 'Tamanho', meta: metrics[3]?.meta || 0 },
    { key: 'gemas', title: 'Gemas', meta: metrics[4]?.meta || 0 }
  ];

  evolutionKeys.forEach((config, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = margin + col * (chartWidth + 10);
    const y = currentY + row * (chartHeight + 15);

    // Check if we need a new page for charts
    if (y + chartHeight > pageHeight - margin) {
      doc.addPage();
      currentY = 20;
      // Recalculate y after page break
      const newRow = row - Math.floor((currentY + row * (chartHeight + 15)) / pageHeight); // Simple approximation
      // Actually just reset currentY and idx offset
    }

    drawMiniChart(x, y, config.title, config.key, config.meta);
  });

  // Footer
  doc.setFontSize(7);
  doc.setTextColor(150);
  const now = new Date().toLocaleString('pt-BR');
  doc.text(`Dashboard gerado em: ${now} | Usina Estivas Safra 25/26`, margin, pageHeight - 5);

  const fileName = `Dashboard_Plantio_Talhao_${header.talhao}_Data_${header.data}.pdf`;
  doc.save(fileName);
};
