/**
 * Smart Tracking PDF Export Utilities
 * Generates executive DPR PDF exports complying with current filters, project scope, and visible state.
 */

import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';
import { normalizePercentageString } from './formatters.js';

/**
 * Capture an HTML DOM element to a high-resolution PNG Data URL and raw Base64.
 * Uses crisp 2x resolution, preserves the active theme background, and hides interactive export buttons.
 */
export async function captureElementToPng(element, options = {}) {
  if (!element) {
    throw new Error('Element not provided for image capture.');
  }

  const scale = (typeof options === 'number') ? options : (options.scale || 2);
  const hideActionButtons = options.hideActionButtons !== false;
  let bg = null;
  if (typeof options === 'object' && options.backgroundColor !== undefined) {
    bg = options.backgroundColor;
  }
  if (!bg) {
    try {
      const computed = window.getComputedStyle(element).backgroundColor;
      if (computed && computed !== 'rgba(0, 0, 0, 0)' && computed !== 'transparent') {
        bg = computed;
      }
    } catch (e) {}
  }
  if (!bg) {
    const isDark = options.isDark || document.documentElement.classList.contains('dark') || document.body.classList.contains('dark');
    bg = isDark ? '#0B2033' : '#FFFFFF';
  }

  // Accurately compute full unconstrained dimensions so zero content or columns are cropped
  const rect = element.getBoundingClientRect();
  const fullWidth = options.width || Math.max(element.scrollWidth || 0, element.offsetWidth || 0, Math.ceil(rect.width), 1200);
  const fullHeight = options.height || Math.max(element.scrollHeight || 0, element.offsetHeight || 0, Math.ceil(rect.height));
  const maxElementDim = Math.max(fullWidth, fullHeight, 1);
  const resolvedScale =
    typeof options === 'number'
      ? options
      : (options.scale || (maxElementDim * 4 <= 14000 ? 4 : Math.max(2.5, Math.floor((14000 / maxElementDim) * 10) / 10)));

  const canvas = await html2canvas(element, {
    scale: resolvedScale,
    useCORS: true,
    allowTaint: false,
    backgroundColor: bg,
    logging: false,
    scrollX: 0,
    scrollY: 0,
    width: fullWidth,
    height: fullHeight,
    windowWidth: Math.max(fullWidth + 100, 1920),
    windowHeight: Math.max(fullHeight + 100, 1080),
    onclone: (clonedDoc, clonedElement) => {
      clonedElement.style.width = `${fullWidth}px`;
      clonedElement.style.minWidth = `${fullWidth}px`;
      clonedElement.style.maxWidth = 'none';
      clonedElement.style.overflow = 'visible';
      clonedElement.style.margin = '0';
      clonedElement.style.boxSizing = 'border-box';

      let parent = clonedElement.parentElement;
      while (parent && parent !== clonedDoc.body) {
        parent.style.overflow = 'visible';
        parent.style.maxWidth = 'none';
        parent.style.width = `${fullWidth}px`;
        parent = parent.parentElement;
      }

      if (hideActionButtons) {
        clonedElement.querySelectorAll('[data-export-ignore="true"], .export-action-buttons').forEach((el) => {
          el.style.display = 'none';
        });
        clonedElement.querySelectorAll('button').forEach((btn) => {
          const txt = (btn.textContent || '').trim().toLowerCase();
          if (
            txt.includes('pdf export') ||
            txt.includes('export pdf') ||
            txt.includes('download pdf') ||
            txt.includes('email ') ||
            txt.includes('capturing') ||
            txt.includes('preparing') ||
            txt.includes('reset filters')
          ) {
            btn.style.display = 'none';
          }
        });
      }

      if (typeof options.onclone === 'function') {
        options.onclone(clonedDoc, clonedElement);
      }
    }
  });

  const dataUri = canvas.toDataURL('image/png', 1.0);
  const base64 = dataUri.split(',')[1] || '';
  return { canvas, dataUri, base64 };
}

/**
 * Format timestamp nicely
 */
export function getFormattedExportTimestamp() {
  const now = new Date();
  const day = String(now.getDate()).padStart(2, '0');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const month = months[now.getMonth()];
  const year = now.getFullYear();
  const time = now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true });
  return `${day}-${month}-${year} ${time}`;
}

/**
 * Generates an executive branded PDF for any on-screen Card, Chart, or DPR section.
 * Contains: Project Name, Dashboard Name, Generated Date, Current Filters, Selected Metric, Image.
 */
export async function exportElementToExecutivePdf({
  element,
  title = 'Analytics Card',
  projectName = 'Project',
  dashboardName = 'Smart Tracking',
  selectedMetric = 'InchDia',
  filtersText = 'All Activities',
  orientation = 'landscape',
  format = 'a4',
  returnBase64 = true,
  customFilename = null
}) {
  if (!element) {
    throw new Error('Target DOM element is required for PDF export.');
  }

  const rect = element.getBoundingClientRect();
  const maxElDim = Math.max(element.scrollWidth || 0, element.offsetWidth || 0, Math.ceil(rect.width), element.scrollHeight || 0, Math.ceil(rect.height), 1);
  const highResScale = maxElDim * 4 <= 14000 ? 4 : Math.max(2.5, Math.floor((14000 / maxElDim) * 10) / 10);

  // 1. Capture element to high-res canvas
  const canvas = await html2canvas(element, {
    scale: highResScale,
    useCORS: true,
    allowTaint: true,
    backgroundColor: '#0B192C',
    logging: false
  });

  const imgData = canvas.toDataURL('image/png', 1.0);
  const imgWidth = canvas.width;
  const imgHeight = canvas.height;

  // 2. Initialize jsPDF
  const doc = new jsPDF({
    orientation,
    unit: 'mm',
    format
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 12;
  const contentWidth = pageWidth - marginX * 2;

  // 3. Header Block (Navy gradient banner)
  doc.setFillColor(11, 25, 44); // #0B192C
  doc.rect(0, 0, pageWidth, 24, 'F');

  // Accent Line
  doc.setFillColor(14, 165, 233); // #0EA5E9
  doc.rect(0, 23.5, pageWidth, 1.2, 'F');

  // Header Text
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(255, 255, 255);
  doc.text('SMART TRACKING  |  CPSC ANALYTICS', marginX, 10);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(186, 230, 253);
  doc.text(`${title.toUpperCase()}  •  ${projectName.toUpperCase()}`, marginX, 17);

  const genDateStr = getFormattedExportTimestamp();
  doc.setFontSize(8);
  doc.setTextColor(148, 163, 184);
  doc.text(`Generated: ${genDateStr}`, pageWidth - marginX, 10, { align: 'right' });
  doc.text(`Metric: ${selectedMetric}  |  Filters: ${filtersText}`, pageWidth - marginX, 17, { align: 'right' });

  // 4. Metadata Box
  let currentY = 28;
  doc.setFillColor(241, 245, 249); // #F1F5F9
  doc.roundedRect(marginX, currentY, contentWidth, 10, 2, 2, 'F');
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(marginX, currentY, contentWidth, 10, 2, 2, 'S');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(30, 41, 59);
  doc.text('PROJECT:', marginX + 4, currentY + 6.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(2, 132, 199);
  doc.text(projectName, marginX + 22, currentY + 6.5);

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(30, 41, 59);
  doc.text('ACTIVE METRIC:', marginX + 75, currentY + 6.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(15, 23, 42);
  doc.text(selectedMetric, marginX + 104, currentY + 6.5);

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(30, 41, 59);
  doc.text('REPORT CONTEXT:', marginX + 145, currentY + 6.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text(title, marginX + 178, currentY + 6.5);

  currentY += 14;

  // 5. Render Captured Image Scaled to Fit Available Space
  const availableHeight = pageHeight - currentY - 14; // Leave 14mm for footer
  const imgAspect = imgWidth / imgHeight;
  let renderWidth = contentWidth;
  let renderHeight = renderWidth / imgAspect;

  if (renderHeight > availableHeight) {
    renderHeight = availableHeight;
    renderWidth = renderHeight * imgAspect;
  }

  const renderX = marginX + (contentWidth - renderWidth) / 2;
  doc.addImage(imgData, 'PNG', renderX, currentY, renderWidth, renderHeight, undefined, 'FAST');

  // 6. Footer Block
  const footerY = pageHeight - 6;
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.line(marginX, footerY - 4, pageWidth - marginX, footerY - 4);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(148, 163, 184);
  doc.text('CONFIDENTIAL  —  CPSC SMART TRACKING EXECUTIVE ANALYTICS SYSTEM', marginX, footerY);
  doc.text('Page 1 of 1', pageWidth - marginX, footerY, { align: 'right' });

  // Filename sanitation
  const cleanTitle = title.replace(/[^a-zA-Z0-9_-]/g, '_');
  const cleanProj = projectName.replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = customFilename || `${cleanProj}_${cleanTitle}_${new Date().toISOString().slice(0, 10)}.pdf`;

  if (returnBase64) {
    const dataUri = doc.output('datauristring');
    const base64 = dataUri.split(',')[1] || '';
    return { success: true, filename, base64, dataUri, doc };
  }

  // Save to file
  if (typeof window !== 'undefined' && window.electronAPI?.saveExportFile) {
    try {
      const dataUri = doc.output('datauristring');
      const base64Data = dataUri.split(',')[1] || '';
      const saveRes = await window.electronAPI.saveExportFile({
        defaultName: filename,
        extension: 'pdf',
        base64Data
      });
      return { success: !saveRes?.canceled, filename, filePath: saveRes?.filePath };
    } catch (e) {
      console.warn('Electron save fallback:', e);
    }
  }

  doc.save(filename);
  return { success: true, filename, doc };
}

/**
 * Authoritative DPR Report Table Capture Engine
 * Clones the live DPR table into an off-screen isolated container, enforces complete unconstrained
 * 1660px natural dimensions, transfers row backgrounds to cells to prevent html2canvas from painting
 * over rowspanned cells (Project, UG, Scope, Hold, Field Markup Pending), strips sticky positioning,
 * and captures at high-resolution 2x scale with zero clipping and zero UI flicker.
 */
export async function captureDprTableToPng(sourceTable, options = {}) {
  if (!sourceTable) {
    throw new Error('DPR table element not provided for image capture.');
  }

  // Ensure we are targeting the <table> element
  const tableEl = sourceTable.tagName?.toLowerCase() === 'table'
    ? sourceTable
    : (sourceTable.querySelector('table') || sourceTable);

  const isDark = Boolean(options.isDark);
  const themeBg = options.backgroundColor || (isDark ? '#0F172A' : '#FFFFFF');
  const textColor = isDark ? '#F1F5F9' : '#0F172A';

  const tableWidth = 1660; // Authoritative width of the 17-column DPR table

  // 1. Create temporary off-screen export container (Step 2 of Requirement 4)
  const exportHost = document.createElement('div');
  exportHost.id = 'dpr-export-isolated-host';
  exportHost.style.position = 'fixed';
  exportHost.style.top = '0';
  exportHost.style.left = '0';
  exportHost.style.width = `${tableWidth}px`;
  exportHost.style.minWidth = `${tableWidth}px`;
  exportHost.style.maxWidth = `${tableWidth}px`;
  exportHost.style.height = 'auto';
  exportHost.style.maxHeight = 'none';
  exportHost.style.zIndex = '-99999';
  exportHost.style.pointerEvents = 'none';
  exportHost.style.overflow = 'visible';
  exportHost.style.visibility = 'visible';
  exportHost.style.opacity = '1';
  exportHost.style.background = themeBg;
  exportHost.style.margin = '0';
  exportHost.style.padding = '0';

  // 2. Deep clone the DPR table (Step 2 of Requirement 4)
  const clonedTable = tableEl.cloneNode(true);

  // 3. Apply full-width and remove scroll constraints (Step 3 & 4 of Requirement 4)
  clonedTable.style.width = `${tableWidth}px`;
  clonedTable.style.minWidth = `${tableWidth}px`;
  clonedTable.style.maxWidth = `${tableWidth}px`;
  clonedTable.style.tableLayout = 'fixed';
  clonedTable.style.borderCollapse = 'collapse';
  clonedTable.style.overflow = 'visible';
  clonedTable.style.margin = '0';
  clonedTable.style.padding = '0';
  clonedTable.style.background = themeBg;
  clonedTable.style.color = textColor;
  clonedTable.style.fontFamily = "Calibri, Carlito, 'Segoe UI', Arial, sans-serif";

  // 4. Inject explicit <colgroup> with exact column widths for all 17 columns
  const existingColgroups = clonedTable.querySelectorAll('colgroup');
  existingColgroups.forEach(cg => cg.parentNode?.removeChild(cg));

  const colWidths = [
    140, // 1. Project
    80,  // 2. AG / UG
    130, // 3. Overall Scope ID
    110, // 4. Fresh / Revision
    88, 92, // 5. Engg Released ISO (No of Sheets, InchDia)
    88, 92, // 6. Field Markup Received (No of Sheets, InchDia)
    88, 92, // 7. Spooling ISO Completed (No of Sheets, InchDia)
    88, 92, // 8. Spoolgen ISO Checking (No of Sheets, InchDia)
    88, 92, // 9. eALPS Uploading (No of Sheets, InchDia)
    88, 92, // 10. Spoolgen ISO Release To Site (No of Sheets, InchDia)
    120  // 11. Remarks
  ];

  const colgroup = document.createElement('colgroup');
  colWidths.forEach(w => {
    const col = document.createElement('col');
    col.style.width = `${w}px`;
    col.style.minWidth = `${w}px`;
    col.style.maxWidth = `${w}px`;
    colgroup.appendChild(col);
  });
  clonedTable.insertBefore(colgroup, clonedTable.firstChild);

  // 5. Transfer row backgrounds to cells & make <tr> transparent (Requirement 1, 2, 7: Critical Rowspan Fix)
  // html2canvas paints <tr> background boxes row-by-row, which by default obliterates earlier rowspan cells!
  const clonedTrs = clonedTable.querySelectorAll('tr');
  clonedTrs.forEach((tr) => {
    if (tr.classList.contains('dpr-major-divider') || tr.querySelector('td[colspan="17"]')) {
      return;
    }

    const styleAttr = tr.getAttribute('style') || '';
    let trBg = null;
    const bgMatch = styleAttr.match(/background(?:-color)?:\s*([^;]+)/i);
    if (bgMatch) {
      trBg = bgMatch[1].trim();
    }
    if (!trBg) {
      trBg = isDark ? '#1E293B' : '#FFFFFF';
    }

    // Make row transparent so it NEVER paints over rowspan cells from earlier rows
    tr.style.background = 'transparent';
    tr.style.backgroundColor = 'transparent';

    // Assign row background to every child cell that doesn't have an explicit background
    tr.querySelectorAll(':scope > td, :scope > th').forEach((cell) => {
      const cellStyle = cell.getAttribute('style') || '';
      const hasExplicitBg = cellStyle.match(/background(?:-color)?:\s*([^;]+)/i);
      if (!hasExplicitBg) {
        cell.style.backgroundColor = trBg;
        cell.style.background = trBg;
      }
    });
  });

  // 6. Fix all rowspan cells: elevated z-index, relative position, overflow visible, text visible
  clonedTable.querySelectorAll('td[rowspan], th[rowspan]').forEach((cell) => {
    cell.style.position = 'relative';
    cell.style.zIndex = '30';
    cell.style.verticalAlign = 'middle';
    cell.style.textAlign = 'center';
    cell.style.overflow = 'visible';
    cell.style.whiteSpace = 'normal';
    cell.style.wordBreak = 'normal';
    cell.style.textOverflow = 'clip';
    cell.style.boxSizing = 'border-box';

    const isTheadCell = Boolean(cell.closest('thead')) || cell.tagName.toLowerCase() === 'th';
    const cellStyle = cell.getAttribute('style') || '';
    const hasBg = cell.style.backgroundColor || cellStyle.match(/background(?:-color)?:\s*([^;]+)/i);

    if (!hasBg) {
      if (isTheadCell) {
        cell.style.backgroundColor = isDark ? '#0B1E36' : '#0F2744';
        cell.style.background = isDark ? '#0B1E36' : '#0F2744';
        cell.style.color = '#FFFFFF';
      } else {
        cell.style.backgroundColor = isDark ? '#1E293B' : '#FFFFFF';
      }
    }

    // Ensure all inner child nodes wrap and do not clip
    cell.querySelectorAll('div, span, p').forEach((d) => {
      d.style.overflow = 'visible';
      d.style.whiteSpace = 'normal';
      d.style.wordBreak = 'normal';
      d.style.textOverflow = 'clip';
      d.style.lineHeight = '1.3';
      d.style.margin = '0';
      d.style.padding = '0';
      d.style.textAlign = 'center';
    });
  });

  // 6.1. Explicitly enforce all DPR THEAD header rows and cells for email/export clarity
  const theadRows = clonedTable.querySelectorAll('thead tr');
  const navyHeaderBg = isDark ? '#071B30' : '#1F4E79';
  const cyanHeaderBg = isDark ? '#12304D' : '#BDD7EE';
  const cyanHeaderText = isDark ? '#BAE6FD' : '#0F2744';
  const progBandBg = isDark ? '#071B30' : '#1F4E79';
  const subHeaderBg = isDark ? '#0E243C' : '#DDEBF7';
  const subHeaderText = isDark ? '#E2E8F0' : '#000000';

  theadRows.forEach((tr, rowIdx) => {
    tr.style.background = 'transparent';
    tr.style.backgroundColor = 'transparent';

    tr.querySelectorAll('th, td').forEach((cell) => {
      cell.style.overflow = 'visible';
      cell.style.textOverflow = 'clip';
      cell.style.boxSizing = 'border-box';
      cell.style.opacity = '1';
      cell.style.visibility = 'visible';

      if (rowIdx === 0) {
        // ROW 1: FULL-WIDTH DARK NAVY TITLE ROW
        cell.style.backgroundColor = navyHeaderBg;
        cell.style.background = navyHeaderBg;
        cell.style.color = '#FFFFFF';
        cell.style.fontWeight = '700';
        cell.style.fontSize = '13.5px';
        cell.style.textDecoration = 'underline';
        cell.style.verticalAlign = 'middle';
        cell.style.textAlign = 'center';
        cell.style.position = 'relative';
        cell.style.zIndex = '35';
      } else if (rowIdx === 1) {
        // ROW 2: PROJECT BANNER + 6 ACTIVITY HEADERS + REPORT DATE (Light Blue)
        cell.style.backgroundColor = cyanHeaderBg;
        cell.style.background = cyanHeaderBg;
        cell.style.color = cyanHeaderText;
        cell.style.fontWeight = '700';
        cell.style.fontSize = '12px';
        cell.style.verticalAlign = 'middle';
        cell.style.textAlign = 'center';
        cell.style.position = 'relative';
        cell.style.zIndex = '30';
      } else if (rowIdx === 2) {
        // ROW 3: % w.r.t Scope + Stage Percentages (Dark Navy)
        cell.style.backgroundColor = progBandBg;
        cell.style.background = progBandBg;
        cell.style.color = '#FFFFFF';
        cell.style.fontWeight = cell.classList.contains('header-prog-label') ? '700' : '400';
        cell.style.fontSize = '12px';
        cell.style.verticalAlign = 'middle';
        cell.style.textAlign = 'center';
      } else if (rowIdx === 3) {
        // ROW 4: Sub-columns (Project, AG / UG, Overall Scope ID, Fresh / Revision, No. of ISO Sheet, InchDia, Remarks)
        cell.style.backgroundColor = subHeaderBg;
        cell.style.background = subHeaderBg;
        cell.style.color = subHeaderText;
        cell.style.fontWeight = '700';
        cell.style.fontSize = '11px';
        cell.style.verticalAlign = 'middle';
        cell.style.textAlign = 'center';
      }

      // Ensure child elements inside header cells inherit crisp contrast
      cell.querySelectorAll('*').forEach((child) => {
        child.style.overflow = 'visible';
        child.style.visibility = 'visible';
        child.style.opacity = '1';
        if (rowIdx === 0 || rowIdx === 2) {
          child.style.color = '#FFFFFF';
        } else if (rowIdx === 1) {
          child.style.color = cyanHeaderText;
        } else if (rowIdx === 3) {
          child.style.color = subHeaderText;
        }
      });
    });
  });

  // 7. Strip sticky positioning, transforms, overflow:hidden, and ellipsis (Requirement 6)
  clonedTable.querySelectorAll('*').forEach((el) => {
    if (el.style.position === 'sticky') {
      el.style.position = 'static';
      el.style.top = 'auto';
      el.style.left = 'auto';
      el.style.right = 'auto';
      el.style.bottom = 'auto';
    }
    if (el.style.overflow === 'hidden' || el.style.overflowX === 'hidden' || el.style.overflowY === 'hidden') {
      el.style.overflow = 'visible';
    }
    if (el.style.textOverflow === 'ellipsis') {
      el.style.textOverflow = 'clip';
    }
    if (el.style.transform && el.style.transform !== 'none') {
      el.style.transform = 'none';
    }
    el.style.boxSizing = 'border-box';
  });

  // 8. Optional DPR Screen Header Banner (when capturing screen screenshot)
  if (options.bannerInfo) {
    const info = options.bannerInfo;
    const bannerEl = document.createElement('div');
    bannerEl.style.width = `${tableWidth}px`;
    bannerEl.style.boxSizing = 'border-box';
    bannerEl.style.padding = '16px 24px';
    bannerEl.style.background = isDark ? '#0B2033' : '#FFFFFF';
    bannerEl.style.borderBottom = isDark ? '2px solid #0EA5E9' : '2px solid #0F2744';
    bannerEl.style.display = 'flex';
    bannerEl.style.alignItems = 'center';
    bannerEl.style.justifyContent = 'space-between';
    bannerEl.style.fontFamily = "Calibri, Carlito, 'Segoe UI', Arial, sans-serif";

    const titleText = `SPOOLING PROGRESS - ${(info.projectName || 'PROJECT').toUpperCase()}`;
    const dateText = info.dateLabel || '';
    bannerEl.innerHTML = `
      <div style="display:flex;align-items:center;gap:12px;">
        <div style="background:#0F2744;color:#FFFFFF;font-size:12px;font-weight:800;padding:5px 10px;border-radius:6px;letter-spacing:0.6px;">DPR</div>
        <div>
          <div style="font-size:18px;font-weight:800;color:${isDark ? '#F1F5F9' : '#0F172A'};letter-spacing:0.3px;">${titleText}</div>
          <div style="font-size:12.5px;font-weight:600;color:${isDark ? '#94A3B8' : '#475569'};margin-top:2px;">Report Date: <strong style="color:${isDark ? '#F1F5F9' : '#0F172A'};">${dateText}</strong></div>
        </div>
      </div>
      <div style="display:flex;align-items:center;gap:22px;font-size:13px;font-weight:600;color:${isDark ? '#CBD5E1' : '#475569'};">
        <div>AG Scope: <strong style="color:${isDark ? '#60A5FA' : '#1D4ED8'};font-weight:800;">${info.agScopeText || '-'}</strong></div>
        <div>UG Scope: <strong style="color:${isDark ? '#34D399' : '#047857'};font-weight:800;">${info.ugScopeText || '-'}</strong></div>
        <div>Overall Scope: <strong style="color:#D97706;font-size:14.5px;font-weight:800;">${info.totalScopeText || '-'}</strong></div>
      </div>
    `;
    exportHost.appendChild(bannerEl);
  }

  // Normalize any trailing ".0" percentage text inside cloned table before snapshot (e.g., 100.0% -> 100%)
  clonedTable.querySelectorAll('th, td, span, div').forEach((node) => {
    if (node.childNodes && node.childNodes.length === 1 && node.firstChild.nodeType === 3) {
      const txt = node.firstChild.nodeValue || '';
      if (txt.includes('%')) {
        node.firstChild.nodeValue = normalizePercentageString(txt);
      }
    }
  });
  clonedTable.style.webkitFontSmoothing = 'antialiased';

  // Mount offscreen host to DOM & wait for fonts
  exportHost.appendChild(clonedTable);
  document.body.appendChild(exportHost);

  try {
    if (document.fonts && document.fonts.ready) {
      try {
        await document.fonts.ready;
      } catch (e) {}
    }
    await new Promise((resolve) => setTimeout(resolve, 140));

    const captureTarget = options.bannerInfo ? exportHost : clonedTable;
    const finalHeight = Math.ceil(captureTarget.offsetHeight || captureTarget.scrollHeight || 700);
    const maxDprDim = Math.max(tableWidth, finalHeight, 1);
    const highResDprScale = options.scale || (maxDprDim * 4 <= 14000 ? 4 : Math.max(2.5, Math.floor((14000 / maxDprDim) * 10) / 10));

    // 9. Capture using html2canvas at high-DPI resolution (up to 4x)
    const canvas = await html2canvas(captureTarget, {
      scale: highResDprScale,
      useCORS: true,
      allowTaint: false,
      backgroundColor: themeBg,
      logging: false,
      width: tableWidth,
      height: finalHeight,
      windowWidth: tableWidth + 50,
      windowHeight: finalHeight + 50,
      scrollX: 0,
      scrollY: 0,
      x: 0,
      y: 0
    });

    const dataUri = canvas.toDataURL('image/png', 1.0);
    const base64 = dataUri.split(',')[1] || '';

    return {
      canvas,
      dataUri,
      base64,
      width: tableWidth,
      height: finalHeight
    };
  } finally {
    // 10. Clean up temporary export container (Step 8 of Requirement 4)
    try {
      if (exportHost && exportHost.parentNode) {
        exportHost.parentNode.removeChild(exportHost);
      }
    } catch (e) {}
  }
}

/**
 * Robustly parses date strings (YYYY-MM-DD, DD-MMM-YYYY, DD/MM/YYYY) or Date objects.
 * Sets time to local noon (12:00:00) to eliminate any UTC/local timezone shifts across environments.
 */
export function parseDprDate(dateStr) {
  if (!dateStr) return null;
  if (dateStr instanceof Date && !isNaN(dateStr.getTime())) return dateStr;
  const s = String(dateStr).trim();
  // Match YYYY-MM-DD or YYYY/MM/DD
  const ymdMatch = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (ymdMatch) {
    const y = parseInt(ymdMatch[1], 10);
    const m = parseInt(ymdMatch[2], 10) - 1;
    const d = parseInt(ymdMatch[3], 10);
    return new Date(y, m, d, 12, 0, 0);
  }
  // Match DD-MMM-YYYY (e.g. 20-May-2026)
  const dmyMatch = s.match(/^(\d{1,2})[-/]([A-Za-z]{3})[-/](\d{4})/);
  if (dmyMatch) {
    const d = parseInt(dmyMatch[1], 10);
    const mStr = dmyMatch[2].toLowerCase();
    const y = parseInt(dmyMatch[3], 10);
    const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
    const m = months.indexOf(mStr);
    if (m !== -1) {
      return new Date(y, m, d, 12, 0, 0);
    }
  }
  const fallback = new Date(s);
  if (!isNaN(fallback.getTime())) return fallback;
  return null;
}

/**
 * Format any date input to authoritative DD-MMM-YYYY format (e.g. 20-May-2026)
 */
export function formatDprDate(dateInput) {
  if (!dateInput) return '';
  const d = parseDprDate(dateInput);
  if (!d) return String(dateInput).trim();
  const day = String(d.getDate()).padStart(2, '0');
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const month = months[d.getMonth()];
  const year = d.getFullYear();
  return `${day}-${month}-${year}`;
}

/**
 * Format numeric scope values nicely with commas
 */
function formatDprNumber(val) {
  if (val === null || val === undefined || isNaN(val) || val === '') return '-';
  const num = Math.round(Number(val));
  return num.toLocaleString('en-IN');
}

/**
 * Authoritative Daily Progress Report (DPR) PDF generator.
 * Guarantees 1:1 identical header, dynamic selected date display, metadata box,
 * and high-resolution table rendering.
 */
export async function generateDprPDF({
  tableElement,
  canvas: passedCanvas,
  dataUri: passedDataUri,
  projectName = 'Project',
  selectedDates = [],
  availableDates = [],
  agScope = null,
  ugScope = null,
  totalScope = null,
  reportDate = null,
  isDark = false
} = {}) {
  // 1. Process selected dates (optional filter - date selection is optional)
  const rawSelected = Array.isArray(selectedDates) ? selectedDates.filter(Boolean) : [];
  const hasDateFilter = rawSelected.length > 0;

  // 2. Deduplicate and sort selected dates descending (Newest -> Oldest)
  const uniqueRawDates = hasDateFilter ? Array.from(new Set(rawSelected)) : [];
  const sortedRawDates = uniqueRawDates.sort((a, b) => {
    const da = parseDprDate(a);
    const db = parseDprDate(b);
    if (da && db) {
      return db.getTime() - da.getTime(); // Newest first
    }
    return 0;
  });

  const formattedDates = sortedRawDates.map(formatDprDate);
  const isSingleDate = hasDateFilter && sortedRawDates.length === 1;
  const totalAvailable = Array.isArray(availableDates) ? new Set(availableDates.filter(Boolean)).size : 0;
  const isSelectAll = hasDateFilter && totalAvailable > 1 && sortedRawDates.length >= totalAvailable;

  const latestDate = formattedDates.length > 0 ? formattedDates[0] : null;
  const earliestDate = formattedDates.length > 0 ? formattedDates[formattedDates.length - 1] : null;
  const exportDateTime = getFormattedExportTimestamp();

  // 3. Dynamic Filesystem-Safe Filename
  const cleanProj = (projectName || 'Project').trim().replace(/[/\\?%*:|"<>]/g, '').replace(/\s+/g, '_');
  const filename = !hasDateFilter
    ? `DPR_${cleanProj}.pdf`
    : (isSingleDate
      ? `DPR_${cleanProj}_${formattedDates[0]}.pdf`
      : `DPR_${cleanProj}_${earliestDate}_to_${latestDate}.pdf`);

  // 4. Capture Table element if not already captured
  let canvas = passedCanvas;
  let dataUri = passedDataUri;
  if (!canvas && !dataUri) {
    if (!tableElement) {
      throw new Error('DPR table element or canvas is required for export.');
    }
    const cap = await captureDprTableToPng(tableElement, { isDark, projectName: cleanProj });
    canvas = cap.canvas;
    dataUri = cap.dataUri;
  }

  const imgData = dataUri || canvas.toDataURL('image/png');
  const imgWidth = canvas?.width || 1660;
  const imgHeight = canvas?.height || 600;

  // 7. Initialize jsPDF in A3 Landscape (420 x 297 mm)
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a3'
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // 420 mm
  const pageHeight = doc.internal.pageSize.getHeight(); // 297 mm
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2; // 392 mm

  // 8. Top Header Banner (Deep navy)
  doc.setFillColor(11, 25, 44); // #0B192C
  doc.rect(0, 0, pageWidth, 26, 'F');

  // Accent Line (Cyan blue)
  doc.setFillColor(14, 165, 233); // #0EA5E9
  doc.rect(0, 25, pageWidth, 1.5, 'F');

  // Left Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(255, 255, 255);
  doc.text('SMART TRACKING  |  CPSC ANALYTICS', marginX, 10);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(186, 230, 253);
  doc.text(`DPR REPORT  •  PROJECT: ${cleanProj.toUpperCase()}`, marginX, 18);

  // Right Header Text (Export date & Scope)
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(148, 163, 184);
  doc.text(`Exported On: ${exportDateTime}`, pageWidth - marginX, 10, { align: 'right' });

  const agStr = formatDprNumber(agScope);
  const ugStr = formatDprNumber(ugScope);
  const totStr = formatDprNumber(totalScope);
  const scopeSummaryStr = `AG: ${agStr} ID  |  UG: ${ugStr} ID  |  Total: ${totStr} ID`;

  doc.setTextColor(224, 242, 254);
  doc.text(`Scope: ${scopeSummaryStr}`, pageWidth - marginX, 18, { align: 'right' });

  // 9. Prepare Wrapped Date Lines (Requirement 2 & 3)
  const maxDateLineWidth = contentWidth - 16;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);

  const dateLines = [];
  if (hasDateFilter && !isSingleDate && !isSelectAll) {
    let curLine = '';
    for (let i = 0; i < formattedDates.length; i++) {
      const candidate = curLine ? `${curLine} | ${formattedDates[i]}` : formattedDates[i];
      if (doc.getTextWidth(candidate) <= maxDateLineWidth) {
        curLine = candidate;
      } else {
        if (curLine) dateLines.push(curLine);
        curLine = formattedDates[i];
      }
    }
    if (curLine) dateLines.push(curLine);
  }

  // 10. Compute Metadata Box Height dynamically
  let boxHeight = 20;
  if (hasDateFilter && !isSingleDate && !isSelectAll) {
    const linesCount = Math.max(1, dateLines.length);
    boxHeight = 15 + (linesCount * 4.2);
  }

  const boxY = 29;
  doc.setFillColor(248, 250, 252); // #F8FAFC
  doc.roundedRect(marginX, boxY, contentWidth, boxHeight, 2, 2, 'F');
  doc.setDrawColor(203, 213, 225); // #CBD5E1
  doc.roundedRect(marginX, boxY, contentWidth, boxHeight, 2, 2, 'S');

  // Row 1: Project | Exported On | Scope Summary
  const r1Y = boxY + 5.5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(30, 41, 59);
  doc.text('PROJECT:', marginX + 6, r1Y);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(2, 132, 199);
  doc.text(cleanProj, marginX + 24, r1Y);

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(30, 41, 59);
  doc.text('EXPORTED ON:', marginX + 90, r1Y);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text(exportDateTime, marginX + 118, r1Y);

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(30, 41, 59);
  doc.text('PROJECT SCOPE:', marginX + 220, r1Y);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(scopeSummaryStr, marginX + 252, r1Y);

  // Divider Line inside Metadata Box
  const divY = r1Y + 3.2;
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.line(marginX + 6, divY, marginX + contentWidth - 6, divY);

  // Row 2+: Date Selection (Requirement 1, 2, 3, 4, 7)
  let dY = divY + 4.5;
  if (!hasDateFilter) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    doc.text('Report Date:', marginX + 6, dY);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(2, 132, 199);
    doc.text(reportDate || formatDprDate(new Date()), marginX + 30, dY);

    const filterStartX = marginX + 85;
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text('DPR Filter:', filterStartX, dY);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text('No Date Filter Applied', filterStartX + 20, dY);
  } else if (isSingleDate) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    doc.text('Selected DPR Date:', marginX + 6, dY);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(2, 132, 199);
    doc.text(formattedDates[0], marginX + 41, dY);
  } else if (isSelectAll) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    doc.text('DPR Date Selection:', marginX + 6, dY);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(2, 132, 199);
    doc.text(`All Dates (${sortedRawDates.length})`, marginX + 43, dY);

    const rangeStartX = marginX + 85;
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text('Date Range:', rangeStartX, dY);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(5, 150, 105); // Green
    doc.text(`${earliestDate} to ${latestDate}`, rangeStartX + 22, dY);
  } else {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    doc.text(`Selected DPR Dates (${sortedRawDates.length}):`, marginX + 6, dY);

    dY += 4.2;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(2, 132, 199);
    for (let lineIdx = 0; lineIdx < dateLines.length; lineIdx++) {
      doc.text(dateLines[lineIdx], marginX + 6, dY);
      dY += 4.2;
    }
  }

  // 11. Render DPR Engineering Table Image
  const currentY = boxY + boxHeight + 4;
  const availableHeight = pageHeight - currentY - 11; // 11mm for footer
  const imgAspect = imgWidth / imgHeight;
  let renderWidth = contentWidth;
  let renderHeight = renderWidth / imgAspect;

  if (renderHeight > availableHeight) {
    renderHeight = availableHeight;
    renderWidth = renderHeight * imgAspect;
  }

  const renderX = marginX + (contentWidth - renderWidth) / 2;
  doc.addImage(imgData, 'PNG', renderX, currentY, renderWidth, renderHeight, undefined, 'FAST');

  // 12. Bottom Footer
  const footerY = pageHeight - 5;
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.line(marginX, footerY - 3, pageWidth - marginX, footerY - 3);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(148, 163, 184);
  doc.text('CONFIDENTIAL  —  CPSC SMART TRACKING EXECUTIVE ANALYTICS SYSTEM', marginX, footerY);
  doc.text('Page 1 of 1', pageWidth - marginX, footerY, { align: 'right' });

  // 13. Output base64 data URI
  const pdfDataUri = doc.output('datauristring');
  const pdfBase64 = pdfDataUri.split(',')[1] || '';

  return {
    doc,
    filename,
    pdfBase64,
    formattedDates,
    earliestDate,
    latestDate,
    exportDateTime,
    isSingleDate,
    isSelectAll
  };
}

/**
 * Exports DPR to Executive Landscape A3 PDF ensuring full width from Project to Remarks is visible,
 * perfectly proportional, and uncropped.
 */
export async function exportDprToPdf({
  tableElement,
  canvas,
  dataUri,
  projectName = 'Project',
  selectedDates = [],
  availableDates = [],
  agScope = null,
  ugScope = null,
  totalScope = null,
  reportDate = null,
  isDark = false,
  title = 'Daily Progress Report (DPR)',
  selectedMetric = 'InchDia / ISO Sheets',
  filtersText = 'All Activities',
  customFilename = null
} = {}) {
  // Delegate to common generateDprPDF
  const result = await generateDprPDF({
    tableElement,
    canvas,
    dataUri,
    projectName,
    selectedDates,
    availableDates,
    agScope,
    ugScope,
    totalScope,
    reportDate,
    isDark
  });

  const finalFilename = customFilename || result.filename;

  if (typeof window !== 'undefined' && window.electronAPI?.saveExportFile) {
    try {
      const saveRes = await window.electronAPI.saveExportFile({
        defaultName: finalFilename,
        extension: 'pdf',
        base64Data: result.pdfBase64
      });
      return { success: !saveRes?.canceled, filename: finalFilename, filePath: saveRes?.filePath, ...result };
    } catch (e) {
      console.warn('Electron save fallback:', e);
    }
  }

  result.doc.save(finalFilename);
  return { success: true, filename: finalFilename, ...result };
}
