/**
 * Smart Tracking - Project Scope Analytics PDF Export Utility
 * Generates an executive A4 Landscape PDF report containing:
 * - CPSC Header & Branding
 * - Selected Metric Context: strictly InchDia OR strictly No. of ISO Sheets
 * - Project Scope Summary (AG Scope, UG Scope, Overall Total Scope)
 * - Line Numbers Breakdown (Total Lines, AG, UG, Fresh, Revision, Void, Deleted)
 * - Activity Execution Pipeline (Cumulative Progress % and Stage Totals with AG / UG split)
 */

import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import html2canvas from 'html2canvas';
import { formatPercentage, normalizePercentageString } from './formatters.js';

/**
 * Capture a dashboard analytics card grid (Activity Analytics or Balance Activity Analytics)
 * as a high-resolution PNG snapshot while preserving exact circular rings, colors, labels, and percentages.
 */
async function captureAnalyticsGridSnapshot(gridElement, { columnCount = 5, targetWidth = 1480 } = {}) {
  if (!gridElement || typeof document === 'undefined') return null;

  const isDarkTheme = document.documentElement.getAttribute('data-theme') === 'dark';
  const hostBgColor = isDarkTheme ? '#0F172A' : '#F8FAFC';
  const paddingPx = 16;
  const innerWidth = targetWidth - paddingPx * 2;

  const host = document.createElement('div');
  host.style.cssText = `
    position: fixed;
    left: -20000px;
    top: 0;
    width: ${targetWidth}px;
    padding: ${paddingPx}px;
    background: ${hostBgColor};
    border-radius: 14px;
    box-sizing: border-box;
    pointer-events: none;
    z-index: -1;
    overflow: visible;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Poppins, Helvetica, Arial, sans-serif;
  `;

  const clone = gridElement.cloneNode(true);
  clone.style.display = 'grid';
  clone.style.gridTemplateColumns = `repeat(${columnCount}, minmax(0, 1fr))`;
  clone.style.alignItems = 'stretch';
  clone.style.gap = '16px';
  clone.style.width = `${innerWidth}px`;
  clone.style.minWidth = `${innerWidth}px`;
  clone.style.margin = '0 auto';
  clone.style.padding = '0';
  clone.style.overflow = 'visible';
  clone.style.boxSizing = 'border-box';

  // Enforce uniform card height, margins, padding, and border radius across all grid cards
  Array.from(clone.children).forEach((cardEl) => {
    cardEl.style.height = '100%';
    cardEl.style.margin = '0';
    cardEl.style.padding = '18px 16px';
    cardEl.style.borderRadius = '16px';
    cardEl.style.boxSizing = 'border-box';
  });

  // Disable transitions/animations and ensure visible overflow on cloned descendants
  clone.querySelectorAll('*').forEach((el) => {
    el.style.transition = 'none';
    el.style.animation = 'none';
    if (el.style.overflow === 'hidden') {
      el.style.overflow = 'visible';
    }
  });

  // Serialize inline donut SVGs into rasterized <img> elements so Blink renders strokeDashoffset rings faithfully
  const serializer = new XMLSerializer();
  const svgs = Array.from(clone.querySelectorAll('svg'));
  svgs.forEach((svg) => {
    try {
      const wAttr = parseFloat(svg.getAttribute('width')) || 145;
      const hAttr = parseFloat(svg.getAttribute('height')) || 145;
      const svgClone = svg.cloneNode(true);
      svgClone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      svgClone.setAttribute('width', String(wAttr));
      svgClone.setAttribute('height', String(hAttr));
      if (!svgClone.getAttribute('viewBox')) {
        svgClone.setAttribute('viewBox', `0 0 ${wAttr} ${hAttr}`);
      }

      const rawTransform = svg.style?.transform || '';
      if (rawTransform.includes('-90deg')) {
        const cx = wAttr / 2;
        const cy = hAttr / 2;
        const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        group.setAttribute('transform', `rotate(-90 ${cx} ${cy})`);
        while (svgClone.firstChild) {
          group.appendChild(svgClone.firstChild);
        }
        svgClone.appendChild(group);
      }
      svgClone.removeAttribute('style');

      const svgMarkup = serializer.serializeToString(svgClone);
      const dataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`;
      const img = document.createElement('img');
      img.src = dataUrl;
      img.width = wAttr;
      img.height = hAttr;
      img.style.width = `${wAttr}px`;
      img.style.height = `${hAttr}px`;
      img.style.display = 'block';
      img.style.flexShrink = '0';

      if (svg.parentNode) {
        svg.parentNode.replaceChild(img, svg);
      }
    } catch (svgErr) {
      console.warn('[PDF Export] SVG rasterize fallback:', svgErr);
    }
  });

  host.appendChild(clone);
  document.body.appendChild(host);

  try {
    const imgs = Array.from(clone.querySelectorAll('img'));
    await Promise.all(
      imgs.map((img) =>
        img.decode
          ? img.decode().catch(() => {})
          : new Promise((resolve) => {
              img.onload = resolve;
              img.onerror = resolve;
            })
      )
    );
    await new Promise((resolve) => setTimeout(resolve, 100));

    const hostHeight = Math.ceil(host.scrollHeight || host.offsetHeight || 420);
    const maxSnapDim = Math.max(targetWidth, hostHeight, 1);
    const snapScale = maxSnapDim * 4 <= 14000 ? 4 : Math.max(2.5, Math.floor((14000 / maxSnapDim) * 10) / 10);
    const canvas = await html2canvas(host, {
      scale: snapScale,
      useCORS: true,
      allowTaint: false,
      backgroundColor: hostBgColor,
      logging: false,
      width: targetWidth,
      height: hostHeight,
      windowWidth: targetWidth + 100,
      windowHeight: hostHeight + 100,
      scrollX: 0,
      scrollY: 0,
      x: 0,
      y: 0
    });

    return {
      dataUri: canvas.toDataURL('image/png', 1.0),
      width: canvas.width,
      height: canvas.height
    };
  } finally {
    if (host.parentNode) {
      host.parentNode.removeChild(host);
    }
  }
}

export function formatPdfNumber(val) {
  if (val === null || val === undefined || isNaN(val) || val === '' || val === '-') return '-';
  const num = Number(val);
  if (isNaN(num)) return '-';
  return num.toLocaleString('en-IN');
}

export async function exportProjectScopePdf({
  projectName = 'Project',
  selectedMetric = 'inchdia', // 'inchdia' | 'iso_sheets'
  agScope,
  ugScope,
  totalScope,
  agCompleted,
  ugCompleted,
  totalCompleted,
  agProgressPct = '-',
  ugProgressPct = '-',
  overallProgressPct = '-',
  lineNumbers = {},
  pipelineStages = [],
  activityAnalyticsElement = null,
  balanceAnalyticsElement = null,
  returnBase64 = false
}) {
  const isInchDia = selectedMetric === 'inchdia';
  const unit = isInchDia ? 'ID' : 'Sheets';
  const metricLabel = isInchDia ? 'InchDia' : 'No. of ISO Sheets';

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4'
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // 297 mm
  const pageHeight = doc.internal.pageSize.getHeight(); // 210 mm
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2; // 269 mm
  let currentY = 10;

  // 1. TOP COLOR ACCENT BAR (Cyan to Blue)
  doc.setFillColor(6, 182, 212); // #06B6D4
  doc.rect(marginX, currentY, contentWidth * 0.45, 2.2, 'F');
  doc.setFillColor(37, 99, 235); // #2563EB
  doc.rect(marginX + contentWidth * 0.45, currentY, contentWidth * 0.55, 2.2, 'F');
  currentY += 5.5;

  // 2. REPORT HEADER: CPSC & Report Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(15, 23, 42); // #0F172A
  doc.text('CPSC', marginX, currentY + 4.5);

  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139); // #64748B
  doc.text('CENTRAL PIPING SUPPORT CENTER', marginX + 26, currentY + 4.2);

  const reportTitle = isInchDia
    ? 'PROJECT SCOPE ANALYTICS - INCHDIA REPORT'
    : 'PROJECT SCOPE ANALYTICS - NO. OF ISO SHEETS REPORT';

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(isInchDia ? 2 : 5, isInchDia ? 132 : 150, isInchDia ? 199 : 105);
  doc.text(reportTitle, pageWidth - marginX, currentY + 4.2, { align: 'right' });

  currentY += 8.5;

  // Divider line
  doc.setDrawColor(226, 232, 240); // #E2E8F0
  doc.setLineWidth(0.4);
  doc.line(marginX, currentY, pageWidth - marginX, currentY);
  currentY += 4;

  // 3. METADATA CONTEXT CARD
  const metaBoxHeight = 15;
  doc.setFillColor(248, 250, 252); // #F8FAFC
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.roundedRect(marginX, currentY, contentWidth, metaBoxHeight, 2, 2, 'FD');

  const now = new Date();
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const day = String(now.getDate()).padStart(2, '0');
  const month = months[now.getMonth()];
  const year = now.getFullYear();
  let hours = now.getHours();
  const minutes = String(now.getMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  const timeFormatted = `${day}-${month}-${year} ${String(hours).padStart(2, '0')}:${minutes} ${ampm}`;

  const col1X = marginX + 5;
  const col2X = marginX + 85;
  const col3X = marginX + 160;
  const col4X = marginX + 215;
  const metaRowY1 = currentY + 5.5;
  const metaRowY2 = currentY + 11;

  doc.setFontSize(8.5);

  // Column 1: Project Name
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text('Project Name:', col1X, metaRowY1);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(String(projectName || 'Current Project'), col1X + 22, metaRowY1);

  // Column 2: Selected Metric
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text('Filter / Metric:', col2X, metaRowY1);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(isInchDia ? 2 : 5, isInchDia ? 132 : 150, isInchDia ? 199 : 105);
  doc.text(`${metricLabel} (${unit})`, col2X + 22, metaRowY1);

  // Column 3: Total Line Count
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text('Total Line Count:', col3X, metaRowY1);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(139, 92, 246); // #8B5CF6
  doc.text(String(lineNumbers.totalLines !== null && lineNumbers.totalLines !== undefined ? formatPdfNumber(lineNumbers.totalLines) : '-'), col3X + 27, metaRowY1);

  // Column 4: Timestamp
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text('Export Date:', col4X, metaRowY1);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(timeFormatted, col4X + 18, metaRowY1);

  // Second row in metadata: AG / UG Line breakdown & status
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text('Scope Type:', col1X, metaRowY2);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(isInchDia ? 'InchDia Scope & Fabrication Progress' : 'ISO Sheet Scope & Fabrication Progress', col1X + 22, metaRowY2);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text('Line Breakdown:', col2X, metaRowY2);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(2, 132, 199);
  doc.text(`AG: ${formatPdfNumber(lineNumbers.agLines ?? 0)}`, col2X + 25, metaRowY2);
  doc.setTextColor(100, 116, 139);
  doc.text('|', col2X + 42, metaRowY2);
  doc.setTextColor(5, 150, 105);
  doc.text(`UG: ${formatPdfNumber(lineNumbers.ugLines ?? 0)}`, col2X + 46, metaRowY2);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text('Categories:', col3X, metaRowY2);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(
    `Fresh: ${formatPdfNumber(lineNumbers.freshLines ?? 0)}  |  Rev: ${formatPdfNumber(lineNumbers.revisionLines ?? 0)}  |  Void: ${formatPdfNumber(lineNumbers.voidLines ?? 0)}  |  Del: ${formatPdfNumber(lineNumbers.deletedLines ?? 0)}`,
    col3X + 18,
    metaRowY2
  );

  currentY += metaBoxHeight + 5;

  // 4. SECTION A: SCOPE ANALYTICS SUMMARY TABLE
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text(`1. Scope Summary (${metricLabel})`, marginX, currentY);
  currentY += 2.5;

  const scopeUnitLabel = isInchDia ? 'InchDia' : 'ISO Sheets';

  const scopeTableHeaders = [
    ['Scope Category', isInchDia ? 'Total Scope (InchDia)' : 'Total Scope', `Spooling Completed (${scopeUnitLabel})`, 'Progress %']
  ];

  const finalAgScope = agScope;
  const finalUgScope = ugScope;
  let finalTotalScope = totalScope;
  if (finalAgScope !== null && finalAgScope !== undefined && finalUgScope !== null && finalUgScope !== undefined) {
    finalTotalScope = Number(finalAgScope) + Number(finalUgScope);
  }

  // Calculate Progress % strictly following:
  // AG Progress % = AG Spooling Completed / AG Total Scope * 100
  // UG Progress % = UG Spooling Completed / UG Total Scope * 100
  // Overall Progress % = Overall Spooling Completed / Overall Total Scope * 100
  const calcScopeProgress = (completed, scope, fallbackPct) => {
    if (fallbackPct !== '-' && fallbackPct !== undefined && fallbackPct !== 'N/A') {
      return normalizePercentageString(`${String(fallbackPct).replace(/%/g, '').trim()}%`);
    }
    if (scope !== null && scope !== undefined && Number(scope) > 0 && completed !== null && completed !== undefined) {
      return formatPercentage((Number(completed) / Number(scope)) * 100.0, { decimals: 1 });
    }
    return 'N/A';
  };

  const finalAgProgress = calcScopeProgress(agCompleted, finalAgScope, agProgressPct);
  const finalUgProgress = calcScopeProgress(ugCompleted, finalUgScope, ugProgressPct);
  const finalOverallProgress = calcScopeProgress(totalCompleted, finalTotalScope, overallProgressPct);

  const scopeTableBody = [
    [
      'AG SCOPE',
      finalAgScope !== null && finalAgScope !== undefined ? `${formatPdfNumber(finalAgScope)}${isInchDia ? ' ID' : ''}` : '-',
      agCompleted !== null && agCompleted !== undefined ? `${formatPdfNumber(agCompleted)} ${unit}` : '-',
      finalAgProgress
    ],
    [
      'UG SCOPE',
      finalUgScope !== null && finalUgScope !== undefined ? `${formatPdfNumber(finalUgScope)}${isInchDia ? ' ID' : ''}` : '-',
      ugCompleted !== null && ugCompleted !== undefined ? `${formatPdfNumber(ugCompleted)} ${unit}` : '-',
      finalUgProgress
    ],
    [
      'OVERALL TOTAL SCOPE (AG + UG)',
      finalTotalScope !== null && finalTotalScope !== undefined ? `${formatPdfNumber(finalTotalScope)}${isInchDia ? ' ID' : ''}` : '-',
      totalCompleted !== null && totalCompleted !== undefined ? `${formatPdfNumber(totalCompleted)} ${unit}` : '-',
      finalOverallProgress
    ]
  ];

  autoTable(doc, {
    startY: currentY,
    head: scopeTableHeaders,
    body: scopeTableBody,
    margin: { left: marginX, right: marginX },
    theme: 'grid',
    styles: {
      fontSize: 8.5,
      cellPadding: 2.8,
      font: 'helvetica',
      textColor: [15, 23, 42],
      lineColor: [226, 232, 240],
      lineWidth: 0.25
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      halign: 'left'
    },
    columnStyles: {
      0: { cellWidth: 90, fontStyle: 'bold' },
      1: { cellWidth: 65, halign: 'right', fontStyle: 'bold' },
      2: { cellWidth: 65, halign: 'right', fontStyle: 'bold' },
      3: { cellWidth: 49, halign: 'center', fontStyle: 'bold' }
    },
    didParseCell: (data) => {
      if (data.section === 'body') {
        if (data.row.index === 0) {
          if (data.column.index === 0) data.cell.styles.textColor = [2, 132, 199]; // #0284C7
          if (data.column.index === 3) data.cell.styles.textColor = [2, 132, 199];
        } else if (data.row.index === 1) {
          if (data.column.index === 0) data.cell.styles.textColor = [5, 150, 105]; // #059669
          if (data.column.index === 3) data.cell.styles.textColor = [5, 150, 105];
        } else if (data.row.index === 2) {
          data.cell.styles.fillColor = [254, 243, 199]; // soft amber tint
          if (data.column.index === 0) data.cell.styles.textColor = [217, 119, 6]; // #D97706
          if (data.column.index === 1) data.cell.styles.textColor = [217, 119, 6];
          if (data.column.index === 3) data.cell.styles.textColor = [217, 119, 6];
        }
      }
    }
  });

  currentY = doc.lastAutoTable.finalY + 6.5;

  // 5. SECTION B: ACTIVITY EXECUTION PIPELINE TABLE
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  const pipelineTitle = isInchDia
    ? '2. Activity Execution Pipeline - Cumulative InchDia Progress'
    : '2. Activity Execution Pipeline - Cumulative ISO Sheets Progress';
  doc.text(pipelineTitle, marginX, currentY);
  currentY += 2.5;

  const pipelineTableHeaders = [
    [
      'Code',
      'Activity Name',
      'Cumulative Progress %',
      `Total Value (${unit})`,
      `AG Scope (${unit})`,
      `UG Scope (${unit})`
    ]
  ];

  const pipelineTableBody = pipelineStages.map((stage) => {
    const isScopeRow = stage.shortName === 'SCOPE' || stage.isBase || stage.name === 'Overall Scope';
    if (!isInchDia && isScopeRow) {
      return [
        stage.shortName || 'SCOPE',
        stage.name || 'Overall Scope',
        stage.pct || '100%',
        finalTotalScope !== null && finalTotalScope !== undefined ? formatPdfNumber(finalTotalScope) : (stage.value || '-'),
        finalAgScope !== null && finalAgScope !== undefined ? formatPdfNumber(finalAgScope) : (stage.agValue || '-'),
        finalUgScope !== null && finalUgScope !== undefined ? formatPdfNumber(finalUgScope) : (stage.ugValue || '-')
      ];
    }
    return [
      stage.shortName || '-',
      stage.name || '-',
      normalizePercentageString(stage.pct || '-'),
      stage.value || '-',
      stage.agValue || '-',
      stage.ugValue || '-'
    ];
  });

  autoTable(doc, {
    startY: currentY,
    head: pipelineTableHeaders,
    body: pipelineTableBody,
    margin: { left: marginX, right: marginX },
    theme: 'grid',
    styles: {
      fontSize: 8,
      cellPadding: 2.2,
      font: 'helvetica',
      textColor: [15, 23, 42],
      lineColor: [226, 232, 240],
      lineWidth: 0.25
    },
    headStyles: {
      fillColor: isInchDia ? [2, 132, 199] : [5, 150, 105],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      halign: 'left'
    },
    columnStyles: {
      0: { cellWidth: 32, fontStyle: 'bold' },
      1: { cellWidth: 70 },
      2: { cellWidth: 42, halign: 'center', fontStyle: 'bold' },
      3: { cellWidth: 42, halign: 'right', fontStyle: 'bold' },
      4: { cellWidth: 41, halign: 'right' },
      5: { cellWidth: 42, halign: 'right' }
    },
    didParseCell: (data) => {
      if (data.section === 'body') {
        const stage = pipelineStages[data.row.index];
        if (data.column.index === 0 && stage?.color) {
          // Subtle color accent on code
          data.cell.styles.fontStyle = 'bold';
        }
        if (data.column.index === 4) {
          data.cell.styles.textColor = [2, 132, 199]; // AG blue
        }
        if (data.column.index === 5) {
          data.cell.styles.textColor = [5, 150, 105]; // UG green
        }
      }
    }
  });

  currentY = (doc.lastAutoTable?.finalY || currentY) + 7;

  // Helper to append a high-res chart section without splitting charts across pages
  const drawContinuationHeader = () => {
    doc.setFillColor(6, 182, 212);
    doc.rect(marginX, 10, contentWidth * 0.45, 1.8, 'F');
    doc.setFillColor(37, 99, 235);
    doc.rect(marginX + contentWidth * 0.45, 10, contentWidth * 0.55, 1.8, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(`${String(projectName || 'Project')}  •  ${metricLabel} Analytics Charts`, marginX, 17);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text(timeFormatted, pageWidth - marginX, 17, { align: 'right' });

    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.35);
    doc.line(marginX, 19.5, pageWidth - marginX, 19.5);
  };

  const activitySectionTitle = isInchDia
    ? '3. Activity Analytics - InchDia Progress & Category Breakdown'
    : '3. ISO Sheets Completed Analytics - Progress & Category Breakdown';
  const balanceSectionTitle = isInchDia
    ? '4. Balance Activity Analytics - Remaining InchDia Scope'
    : '4. ISO Sheets Balance Analytics - Remaining ISO Sheets Scope';

  // Capture Section 3 (5 cards) and Section 4 (4 cards) sequentially using matching card widths & spacing
  const activitySnap = activityAnalyticsElement
    ? await captureAnalyticsGridSnapshot(activityAnalyticsElement, {
        columnCount: 5,
        targetWidth: 1520
      })
    : null;
  const balanceSnap = balanceAnalyticsElement
    ? await captureAnalyticsGridSnapshot(balanceAnalyticsElement, {
        columnCount: 4,
        targetWidth: 1219
      })
    : null;

  const maxBottomY = pageHeight - 13;
  const continuationTopY = 24;
  const usablePageHeight = maxBottomY - continuationTopY;
  const titleOffset = 3.5;
  const sectionGap = 7;

  const hasValidActivity = Boolean(activitySnap && activitySnap.width && activitySnap.height);
  const hasValidBalance = Boolean(balanceSnap && balanceSnap.width && balanceSnap.height);

  if (hasValidActivity && hasValidBalance) {
    // Use one shared scale factor across both sections so card width, donuts, fonts, and spacing match identically,
    // and keep Section 4 positioned directly below Section 3 on the same page.
    const maxWidthScale = Math.min(contentWidth / activitySnap.width, contentWidth / balanceSnap.width);
    const verticalOverhead = titleOffset + sectionGap + titleOffset;
    const maxCombinedHeightScale = (usablePageHeight - verticalOverhead) / (activitySnap.height + balanceSnap.height);
    const unifiedScale = Math.min(maxWidthScale, maxCombinedHeightScale);

    const actW = activitySnap.width * unifiedScale;
    const actH = activitySnap.height * unifiedScale;
    const balW = balanceSnap.width * unifiedScale;
    const balH = balanceSnap.height * unifiedScale;
    const totalCombinedHeight = verticalOverhead + actH + balH;

    if (currentY + totalCombinedHeight > maxBottomY) {
      doc.addPage();
      drawContinuationHeader();
      currentY = continuationTopY;
    }

    // 6. SECTION C: ACTIVITY ANALYTICS CHARTS (5 CARDS)
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(15, 23, 42);
    doc.text(activitySectionTitle, marginX, currentY);
    currentY += titleOffset;

    const actX = marginX + (contentWidth - actW) / 2;
    doc.addImage(activitySnap.dataUri, 'PNG', actX, currentY, actW, actH, undefined, 'FAST');
    currentY += actH + sectionGap;

    // 7. SECTION D: BALANCE ACTIVITY ANALYTICS CHARTS (4 CARDS) - DIRECTLY BELOW SECTION C
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(15, 23, 42);
    doc.text(balanceSectionTitle, marginX, currentY);
    currentY += titleOffset;

    const balX = marginX + (contentWidth - balW) / 2;
    doc.addImage(balanceSnap.dataUri, 'PNG', balX, currentY, balW, balH, undefined, 'FAST');
    currentY += balH + 7;
  } else {
    const drawSingleSnapSection = (title, snap) => {
      if (!snap || !snap.width || !snap.height) return;
      const maxSingleSectionHeight = usablePageHeight - 6;
      const scaleFactor = Math.min(contentWidth / snap.width, maxSingleSectionHeight / snap.height);
      const drawW = snap.width * scaleFactor;
      const drawH = snap.height * scaleFactor;

      if (currentY + 6.5 + drawH > maxBottomY) {
        doc.addPage();
        drawContinuationHeader();
        currentY = continuationTopY;
      }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(15, 23, 42);
      doc.text(title, marginX, currentY);
      currentY += titleOffset;

      const drawX = marginX + (contentWidth - drawW) / 2;
      doc.addImage(snap.dataUri, 'PNG', drawX, currentY, drawW, drawH, undefined, 'FAST');
      currentY += drawH + 7;
    };

    if (hasValidActivity) drawSingleSnapSection(activitySectionTitle, activitySnap);
    if (hasValidBalance) drawSingleSnapSection(balanceSectionTitle, balanceSnap);
  }

  // 8. FOOTER ACROSS ALL PAGES
  const totalPages = doc.getNumberOfPages();
  const footerY = pageHeight - 6;
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);

    doc.text(
      `Smart Tracking Scope & Progress Engine • Central Piping Support Center (CPSC) • ${metricLabel} Report`,
      marginX,
      footerY
    );

    doc.text(
      `Page ${p} of ${totalPages}`,
      pageWidth - marginX,
      footerY,
      { align: 'right' }
    );
  }

  // 7. GENERATE DYNAMIC DESCRIPTIVE FILENAME
  const sanitize = (str) =>
    (str || '')
      .toString()
      .replace(/[/\\?%*:|"<>]/g, '')
      .trim()
      .replace(/\s+/g, '_');

  const safeProj = sanitize(projectName || 'Project');
  const metricFileTag = isInchDia ? 'InchDia' : 'ISO_Sheets';
  const fileDateTag = `${day}_${month}_${year}`;
  const filename = `${safeProj}_Project_Scope_Analytics_${metricFileTag}_${fileDateTag}.pdf`;

  // 8. Return Base64 or Save File
  if (returnBase64) {
    const dataUri = doc.output('datauristring');
    const base64Data = dataUri.split(',')[1] || '';
    return { success: true, filename, base64: base64Data, dataUri, doc };
  }

  // 8. SAVE FILE (Electron Native Save Dialog with Web Fallback)
  if (typeof window !== 'undefined' && window.electronAPI?.saveExportFile) {
    try {
      const dataUri = doc.output('datauristring');
      const base64Data = dataUri.split(',')[1] || '';
      const saveRes = await window.electronAPI.saveExportFile({
        defaultName: filename,
        extension: 'pdf',
        base64Data: base64Data
      });
      return { success: !saveRes?.canceled, filename, filePath: saveRes?.filePath };
    } catch (electronErr) {
      console.warn('[PDF Export] Electron saveExportFile fallback:', electronErr);
    }
  }

  doc.save(filename);
  return { success: true, filename };
}
