/**
 * Smart Tracking - Monthly / User Productivity PDF Export Utility
 * Generates an executive A3 Landscape single-page PDF report containing:
 * - CPSC Header & Metadata Block (Project, Activity, Date Range, User, View, Timestamp)
 * - High-Resolution 3D Vertical Pillar Chart Image with Color Legend
 * - Complete Excel-style Data Table with Total and Average columns
 * - Fixed Series Colors: Purple (#9333EA), Blue (#3B82F6), Red (#EF5350), Green (#57B76A)
 * - Zero mismatch with on-screen values
 */

import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import html2canvas from 'html2canvas';

/**
 * Format date & time for PDF export header and filenames
 * Output display format: DD-MMM-YYYY • hh:mm:ss A (e.g. 09-Nov-2026 • 05:13:25 PM)
 * Filesystem-safe format: Monthly_Productivity_<ProjectName>_<Date>_<Time>.pdf
 */
export function formatExportDateTime(d = new Date()) {
  const date = (d instanceof Date && !isNaN(d)) ? d : new Date();
  const day = String(date.getDate()).padStart(2, '0');
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const month = monthNames[date.getMonth()];
  const year = date.getFullYear();

  let hours = date.getHours();
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const seconds = String(date.getSeconds()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12;
  hours = hours ? hours : 12;
  const hoursStr = String(hours).padStart(2, '0');

  const dateStr = `${day}-${month}-${year}`;
  const timeStr = `${hoursStr}:${minutes}:${seconds} ${ampm}`;
  const display = `${dateStr} • ${timeStr}`;

  const fileDate = `${day}-${month}-${year}`;
  const fileTime = `${hoursStr}-${minutes}-${seconds}-${ampm}`;

  return {
    date: dateStr,
    time: timeStr,
    display,
    fileDate,
    fileTime
  };
}

/**
 * Format numeric values matching dashboard screen 1:1
 */
export function formatPdfNumber(val, decimals = 0) {
  if (val === null || val === undefined || isNaN(val) || val === '') return '-';
  const num = Number(val);
  if (isNaN(num)) return '-';
  return num.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  });
}

/**
 * Generate a clean, descriptive PDF filename
 */
export function generateProductivityPdfFilename({
  projectName,
  activityLabel,
  isUserWise,
  isSingleDate,
  singleDate,
  fromDate,
  toDate
}) {
  const sanitize = (str) =>
    (str || '')
      .toString()
      .replace(/[/\\?%*:|"<>]/g, '')
      .trim()
      .replace(/\s+/g, '_');

  const proj = sanitize(projectName || 'Project');
  const act = sanitize(activityLabel || 'All_Activities');

  if (isSingleDate) {
    const d = sanitize(singleDate || fromDate || 'Date');
    return `${proj}_${act}_Daily_Productivity_${d}.pdf`;
  }

  const type = isUserWise ? 'User_Productivity' : 'Monthly_Productivity';
  const from = sanitize(fromDate || 'Start');
  const to = sanitize(toDate || 'End');
  return `${proj}_${act}_${type}_${from}_to_${to}.pdf`;
}

/**
 * Capture Recharts SVG element to high-resolution PNG data URL
 */
export async function captureChartSvgToPng(chartContainerElement, scale = 4) {
  if (!chartContainerElement) return null;

  const svg = chartContainerElement.querySelector('svg.recharts-surface') || chartContainerElement.querySelector('svg');
  if (!svg) return null;

  try {
    const clonedSvg = svg.cloneNode(true);
    clonedSvg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clonedSvg.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');

    const svgWidth = parseFloat(svg.getAttribute('width')) || svg.clientWidth || svg.viewBox?.baseVal?.width || 1200;
    const svgHeight = parseFloat(svg.getAttribute('height')) || svg.clientHeight || svg.viewBox?.baseVal?.height || 400;

    clonedSvg.setAttribute('width', svgWidth);
    clonedSvg.setAttribute('height', svgHeight);

    // Solid white background rect to prevent transparency issues
    const bgRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    bgRect.setAttribute('x', '0');
    bgRect.setAttribute('y', '0');
    bgRect.setAttribute('width', '100%');
    bgRect.setAttribute('height', '100%');
    bgRect.setAttribute('fill', '#FFFFFF');
    clonedSvg.insertBefore(bgRect, clonedSvg.firstChild);

    // Serialize SVG to XML string and resolve CSS variables to literal corporate colors
    let svgString = new XMLSerializer().serializeToString(clonedSvg);
    svgString = svgString
      .replace(/var\(--border-color[^)]*\)/g, '#CBD5E1')
      .replace(/var\(--text-primary[^)]*\)/g, '#0F172A')
      .replace(/var\(--text-secondary[^)]*\)/g, '#64748B')
      .replace(/var\(--bg-card[^)]*\)/g, '#FFFFFF')
      .replace(/var\(--bg-input[^)]*\)/g, '#F8FAFC');

    const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(svgWidth * scale);
    canvas.height = Math.round(svgHeight * scale);

    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.scale(scale, scale);

    await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        try {
          ctx.drawImage(img, 0, 0);
          URL.revokeObjectURL(url);
          resolve();
        } catch (err) {
          URL.revokeObjectURL(url);
          reject(err);
        }
      };
      img.onerror = (err) => {
        URL.revokeObjectURL(url);
        reject(err);
      };
      img.src = url;
    });

    return {
      dataUrl: canvas.toDataURL('image/png', 1.0),
      aspectRatio: svgWidth / svgHeight,
      originalWidth: svgWidth,
      originalHeight: svgHeight
    };
  } catch (err) {
    console.warn('[PDF Export] Could not rasterize chart SVG to PNG:', err);
    return null;
  }
}

/**
 * Format current timestamp for header
 */
function formatGeneratedTimestamp() {
  const d = new Date();
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const day = String(d.getDate()).padStart(2, '0');
  const month = months[d.getMonth()];
  const year = d.getFullYear();
  let hours = d.getHours();
  const minutes = String(d.getMinutes()).padStart(2, '0');
  const seconds = String(d.getSeconds()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  const formattedHours = String(hours).padStart(2, '0');
  return `${day}-${month}-${year} • ${formattedHours}:${minutes}:${seconds} ${ampm}`;
}

/**
 * Automatically determine the full natural unconstrained width of the Productivity Card,
 * including all expanded Recharts SVG bars, months, and Excel table columns.
 */
export function determineFullCardWidth(cardElement) {
  if (!cardElement) return 1600;

  const cardScrollW = cardElement.scrollWidth || 0;
  const cardOffsetW = cardElement.offsetWidth || 0;
  let maxW = Math.max(cardScrollW, cardOffsetW, 1400);
  let innerMaxW = 0;

  // 1. Inspect all scrollable subcontainers and wide children
  const scrollContainers = cardElement.querySelectorAll(
    '[style*="overflow"], .table-excel-container, .chart-stacked-tower-plot'
  );
  scrollContainers.forEach((sc) => {
    if (sc.scrollWidth > innerMaxW) innerMaxW = sc.scrollWidth;
    if (sc.offsetWidth > innerMaxW) innerMaxW = sc.offsetWidth;
    if (sc.firstElementChild) {
      const childScrollW = sc.firstElementChild.scrollWidth || 0;
      const childOffsetW = sc.firstElementChild.offsetWidth || 0;
      if (childScrollW > innerMaxW) innerMaxW = childScrollW;
      if (childOffsetW > innerMaxW) innerMaxW = childOffsetW;
    }
  });

  // 2. Inspect Recharts SVG elements
  const svgs = cardElement.querySelectorAll('svg.recharts-surface, svg');
  svgs.forEach((svg) => {
    const attrW = parseFloat(svg.getAttribute('width'));
    if (attrW && attrW > innerMaxW) innerMaxW = attrW;
    const clientW = svg.clientWidth || 0;
    if (clientW && clientW > innerMaxW) innerMaxW = clientW;
    const boxW = svg.getBoundingClientRect ? svg.getBoundingClientRect().width : 0;
    if (boxW && boxW > innerMaxW) innerMaxW = boxW;
  });

  // 3. Inspect Table elements
  const tables = cardElement.querySelectorAll('table');
  tables.forEach((t) => {
    const tblScrollW = t.scrollWidth || 0;
    const tblOffsetW = t.offsetWidth || 0;
    if (tblScrollW > innerMaxW) innerMaxW = tblScrollW;
    if (tblOffsetW > innerMaxW) innerMaxW = tblOffsetW;
  });

  // 4. Check explicit inline widths in pixels (e.g. summaryChartWidth)
  cardElement.querySelectorAll('[style*="width"]').forEach((el) => {
    const wStr = el.style.width || '';
    if (wStr.endsWith('px')) {
      const numW = parseFloat(wStr);
      if (numW && numW > innerMaxW) innerMaxW = numW;
    }
  });

  // Accommodate card horizontal padding (24px left + 24px right = 48px)
  if (innerMaxW > 0) {
    const candidate = innerMaxW + 48;
    if (candidate > maxW) maxW = candidate;
  }

  return Math.ceil(maxW);
}

/**
 * Capture the ENTIRE chart/report container at full unconstrained width and height
 * without any browser viewport or horizontal scroll clipping.
 * Preserves all months, bars, values inside bars, table columns, header, and legend.
 */
export async function captureFullProductivityChartToImage(cardElement, options = {}) {
  if (!cardElement) {
    throw new Error('Target card element is required for chart capture.');
  }

  // Allow chart rendering / animations to settle
  await new Promise((resolve) => setTimeout(resolve, 300));
  if (document.fonts && document.fonts.ready) {
    try {
      await document.fonts.ready;
    } catch (e) {}
  }

  const isDark = Boolean(
    options.isDark !== undefined
      ? options.isDark
      : (document.documentElement.classList.contains('dark') || document.body.classList.contains('dark'))
  );
  const bgColor = options.backgroundColor || (isDark ? '#0B2033' : '#FFFFFF');
  const fullWidth = determineFullCardWidth(cardElement);
  const innerTargetWidth = fullWidth - 48;

  // 1. Temporary off-screen export host
  const exportHost = document.createElement('div');
  exportHost.id = 'productivity-card-a3-export-host';
  exportHost.style.position = 'fixed';
  exportHost.style.top = '0';
  exportHost.style.left = '0';
  exportHost.style.width = `${fullWidth}px`;
  exportHost.style.minWidth = `${fullWidth}px`;
  exportHost.style.maxWidth = `${fullWidth}px`;
  exportHost.style.height = 'auto';
  exportHost.style.maxHeight = 'none';
  exportHost.style.zIndex = '-99999';
  exportHost.style.pointerEvents = 'none';
  exportHost.style.overflow = 'visible';
  exportHost.style.visibility = 'visible';
  exportHost.style.opacity = '1';
  exportHost.style.background = bgColor;
  exportHost.style.margin = '0';
  exportHost.style.padding = '0';

  // 2. Deep clone target card
  const clonedCard = cardElement.cloneNode(true);

  // 3. Unconstrain cloned card to full calculated width
  clonedCard.style.width = `${fullWidth}px`;
  clonedCard.style.minWidth = `${fullWidth}px`;
  clonedCard.style.maxWidth = `${fullWidth}px`;
  clonedCard.style.overflow = 'visible';
  clonedCard.style.boxSizing = 'border-box';
  clonedCard.style.background = bgColor;
  clonedCard.style.margin = '0';

  // 4. Synchronize live form values (Select dropdowns and input fields)
  const origSelects = cardElement.querySelectorAll('select');
  const cloneSelects = clonedCard.querySelectorAll('select');
  origSelects.forEach((orig, idx) => {
    const clone = cloneSelects[idx];
    if (clone) {
      clone.value = orig.value;
      clone.selectedIndex = orig.selectedIndex;
      Array.from(clone.options).forEach((opt, optIdx) => {
        if (optIdx === orig.selectedIndex) {
          opt.setAttribute('selected', 'selected');
          opt.selected = true;
        } else {
          opt.removeAttribute('selected');
          opt.selected = false;
        }
      });
    }
  });

  const origInputs = cardElement.querySelectorAll('input, textarea');
  const cloneInputs = clonedCard.querySelectorAll('input, textarea');
  origInputs.forEach((orig, idx) => {
    const clone = cloneInputs[idx];
    if (clone) {
      clone.value = orig.value;
      clone.setAttribute('value', orig.value);
    }
  });

  // 4b. Format and render static filter text representations (Category, Metric, User, Dates)
  if (options.filterValues) {
    const fv = options.filterValues;
    const isDarkTheme = isDark;

    const createValBox = (text, minW = '120px') => {
      const box = document.createElement('div');
      box.style.cssText = `
        height: 34px;
        padding: 0 12px;
        border-radius: 8px;
        border: ${isDarkTheme ? '1px solid rgba(56, 189, 248, 0.35)' : '1px solid #CBD5E1'};
        background: ${isDarkTheme ? '#0A1E31' : '#FFFFFF'};
        color: ${isDarkTheme ? '#F1F5F9' : '#1E293B'};
        font-size: 12px;
        font-weight: 700;
        display: flex;
        align-items: center;
        min-width: ${minW};
        box-sizing: border-box;
        white-space: nowrap;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      `;
      box.textContent = text || '-';
      return box;
    };

    // Category
    const catContainer = clonedCard.querySelector('[data-export-filter="category"]');
    if (catContainer) {
      const labelSpan = catContainer.querySelector('span');
      catContainer.innerHTML = '';
      if (labelSpan) catContainer.appendChild(labelSpan);
      catContainer.appendChild(createValBox(fv.categoryLabel || 'All Categories', '145px'));
    }

    // Metric
    const metricContainer = clonedCard.querySelector('[data-export-filter="metric"]');
    if (metricContainer) {
      const labelSpan = metricContainer.querySelector('span');
      metricContainer.innerHTML = '';
      if (labelSpan) metricContainer.appendChild(labelSpan);
      metricContainer.appendChild(createValBox(fv.metricLabel || 'All Metrics', '135px'));
    }

    // User
    const userContainer = clonedCard.querySelector('[data-export-filter="user"]');
    if (userContainer) {
      const labelSpan = userContainer.querySelector('span');
      userContainer.innerHTML = '';
      if (labelSpan) userContainer.appendChild(labelSpan);
      userContainer.appendChild(createValBox(fv.userLabel || 'All Users', '155px'));
    }

    // From Date
    const fromContainer = clonedCard.querySelector('[data-export-filter="from-date"]');
    if (fromContainer) {
      const labelSpan = fromContainer.querySelector('span');
      fromContainer.innerHTML = '';
      if (labelSpan) fromContainer.appendChild(labelSpan);
      fromContainer.appendChild(createValBox(fv.fromDate || 'From Date', '145px'));
    }

    // To Date
    const toContainer = clonedCard.querySelector('[data-export-filter="to-date"]');
    if (toContainer) {
      const labelSpan = toContainer.querySelector('span');
      toContainer.innerHTML = '';
      if (labelSpan) toContainer.appendChild(labelSpan);
      toContainer.appendChild(createValBox(fv.toDate || 'To Date', '145px'));
    }

    // Fallback scanner by label text in case data-export-filter attribute was not found
    clonedCard.querySelectorAll('div').forEach((div) => {
      if (div.getAttribute('data-export-filter')) return;
      const firstSpan = div.querySelector('span');
      if (!firstSpan) return;
      const txt = (firstSpan.textContent || '').trim().toLowerCase();
      if (txt === 'category' && fv.categoryLabel && div.children.length > 1) {
        const target = div.children[1];
        if (target && target.tagName !== 'DIV') {
          target.replaceWith(createValBox(fv.categoryLabel, '145px'));
        }
      } else if (txt === 'metric' && fv.metricLabel && div.children.length > 1) {
        const target = div.children[1];
        if (target && target.tagName !== 'DIV') {
          target.replaceWith(createValBox(fv.metricLabel, '135px'));
        }
      } else if (txt === 'user' && fv.userLabel && div.children.length > 1) {
        const target = div.children[1];
        if (target && target.tagName !== 'DIV') {
          target.replaceWith(createValBox(fv.userLabel, '155px'));
        }
      }
    });
  }

  // 4c. Prepend clean export-only header block if provided
  if (options.exportHeader) {
    const {
      projectName = 'Project',
      generatedDateTime = '',
      currentActivityLabel = '',
      viewModeLabel = ''
    } = options.exportHeader;

    const isDarkTheme = isDark;
    const headerDiv = document.createElement('div');
    headerDiv.className = 'export-only-header';
    headerDiv.style.cssText = `
      display: flex;
      flex-direction: column;
      gap: 12px;
      margin-bottom: 20px;
      padding: 18px 24px;
      border-radius: 12px;
      border: 1px solid ${isDarkTheme ? 'rgba(56, 189, 248, 0.35)' : '#CBD5E1'};
      background: ${isDarkTheme ? '#071522' : '#F8FAFC'};
      box-sizing: border-box;
      width: 100%;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    `;

    headerDiv.innerHTML = `
      <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 14px; border-bottom: 2px solid ${isDarkTheme ? 'rgba(56, 189, 248, 0.25)' : '#E2E8F0'}; padding-bottom: 12px;">
        <div>
          <h1 style="margin: 0; font-size: 22px; font-weight: 800; color: ${isDarkTheme ? '#38BDF8' : '#1E40AF'}; letter-spacing: 0.5px; text-transform: uppercase;">
            MONTHLY PRODUCTIVITY REPORT
          </h1>
          <div style="margin-top: 6px; font-size: 15px; font-weight: 700; color: ${isDarkTheme ? '#F1F5F9' : '#0F172A'};">
            <span style="color: ${isDarkTheme ? '#94A3B8' : '#64748B'}; font-weight: 600;">Project: </span>
            <span style="color: ${isDarkTheme ? '#38BDF8' : '#2563EB'}; font-weight: 800;">${projectName}</span>
          </div>
        </div>
        <div style="text-align: right;">
          <div style="font-size: 13.5px; font-weight: 700; color: ${isDarkTheme ? '#CBD5E1' : '#334155'};">
            <span style="color: ${isDarkTheme ? '#94A3B8' : '#64748B'}; font-weight: 600;">Generated: </span>
            <span style="font-family: inherit; font-weight: 800; color: ${isDarkTheme ? '#F1F5F9' : '#0F172A'};">${generatedDateTime}</span>
          </div>
          ${(currentActivityLabel || viewModeLabel) ? `
            <div style="margin-top: 4px; font-size: 12px; font-weight: 600; color: ${isDarkTheme ? '#94A3B8' : '#64748B'};">
              ${currentActivityLabel ? `<span>Stage: </span><strong style="color: ${isDarkTheme ? '#F1F5F9' : '#0F172A'};">${currentActivityLabel}</strong>` : ''}
              ${(currentActivityLabel && viewModeLabel) ? `<span style="margin: 0 6px;">•</span>` : ''}
              ${viewModeLabel ? `<span>View: </span><strong style="color: ${isDarkTheme ? '#F1F5F9' : '#0F172A'};">${viewModeLabel}</strong>` : ''}
            </div>
          ` : ''}
        </div>
      </div>
    `;

    clonedCard.insertBefore(headerDiv, clonedCard.firstChild);
  }

  // 5. Hide interactive action buttons from the exported view: Reset Filters, Download PDF
  clonedCard.querySelectorAll('[data-export-ignore="true"], .export-action-buttons').forEach((el) => {
    el.style.display = 'none';
  });
  clonedCard.querySelectorAll('button').forEach((btn) => {
    const txt = (btn.textContent || '').trim().toLowerCase();
    if (
      txt.includes('reset') ||
      txt.includes('download') ||
      txt.includes('email') ||
      txt.includes('pdf') ||
      txt.includes('capturing') ||
      txt.includes('preparing') ||
      txt.includes('generating') ||
      txt.includes('retry')
    ) {
      btn.style.display = 'none';
    }
  });

  // 6. Hide live loading shimmer / banners
  clonedCard.querySelectorAll('[style*="position: absolute"]').forEach((el) => {
    const txt = (el.textContent || '').trim().toLowerCase();
    if (txt.includes('updating') || txt.includes('shimmer')) {
      el.style.display = 'none';
    }
  });

  // 7. Strip overflow and scroll limits from all descendants
  clonedCard.querySelectorAll('*').forEach((el) => {
    if (el.style.overflow === 'auto' || el.style.overflow === 'hidden' || el.style.overflow === 'scroll') {
      el.style.overflow = 'visible';
    }
    if (el.style.overflowX === 'auto' || el.style.overflowX === 'hidden' || el.style.overflowX === 'scroll') {
      el.style.overflowX = 'visible';
    }
    if (el.style.overflowY === 'auto' || el.style.overflowY === 'hidden' || el.style.overflowY === 'scroll') {
      el.style.overflowY = 'visible';
    }
    if (el.style.position === 'sticky') {
      el.style.position = 'static';
    }
    if (el.style.textOverflow === 'ellipsis') {
      el.style.textOverflow = 'clip';
    }
  });

  // 8. Ensure chart plots, table containers, and tables expand cleanly across innerTargetWidth
  const chartWrapper = clonedCard.querySelector('.chart-stacked-tower-plot');
  if (chartWrapper && chartWrapper.parentElement) {
    const intermediateDiv = chartWrapper.parentElement;
    intermediateDiv.style.width = `${innerTargetWidth}px`;
    intermediateDiv.style.minWidth = `${innerTargetWidth}px`;
    intermediateDiv.style.maxWidth = 'none';
    intermediateDiv.style.overflow = 'visible';
  }

  clonedCard.querySelectorAll('.chart-stacked-tower-plot').forEach((el) => {
    el.style.width = '100%';
    el.style.maxWidth = 'none';
    el.style.overflow = 'visible';
  });

  clonedCard.querySelectorAll('.table-excel-container').forEach((el) => {
    el.style.width = '100%';
    el.style.maxWidth = 'none';
    el.style.overflow = 'visible';
  });

  clonedCard.querySelectorAll('table').forEach((tbl) => {
    tbl.style.width = '100%';
    tbl.style.maxWidth = 'none';
  });

  // Ensure Recharts SVG takes proper rendered width
  const clonedSvg = clonedCard.querySelector('svg.recharts-surface') || clonedCard.querySelector('svg');
  if (clonedSvg) {
    const currentSvgW = parseFloat(clonedSvg.getAttribute('width')) || 0;
    if (innerTargetWidth > currentSvgW && currentSvgW === 0) {
      clonedSvg.setAttribute('width', innerTargetWidth);
    }
  }

  // 9. Mount offscreen host to DOM
  exportHost.appendChild(clonedCard);
  document.body.appendChild(exportHost);

  try {
    await new Promise((resolve) => setTimeout(resolve, 200));

    const finalHeight = Math.ceil(clonedCard.offsetHeight || clonedCard.scrollHeight || 750);

    // 10. High-resolution capture (up to 4x scale within safe canvas bounds)
    const maxCardDim = Math.max(fullWidth, finalHeight, 1);
    const scale = options.scale || (maxCardDim * 4 <= 14000 ? 4 : Math.max(2.5, Math.floor((14000 / maxCardDim) * 10) / 10));
    const canvas = await html2canvas(clonedCard, {
      scale,
      useCORS: true,
      allowTaint: false,
      backgroundColor: bgColor,
      logging: false,
      width: fullWidth,
      height: finalHeight,
      windowWidth: fullWidth + 100,
      windowHeight: finalHeight + 100,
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
      fullWidth,
      finalHeight
    };
  } finally {
    if (exportHost && exportHost.parentNode) {
      exportHost.parentNode.removeChild(exportHost);
    }
  }
}

/**
 * Fits the full high-resolution chart image inside ONE single A3 Landscape page (420 x 297 mm)
 * using strict proportional scaling: scale = min(A3PrintableWidth / imageWidth, A3PrintableHeight / imageHeight)
 * Never stretches the image independently in X or Y. Centers horizontally and vertically.
 */
export async function generateProductivityA3Pdf({
  cardElement,
  projectName = 'Project',
  title = 'Monthly Productivity',
  viewModeLabel = 'Month Wise',
  customFilename = null,
  isDark = false,
  exportHeader = null,
  filterValues = null
}) {
  if (!cardElement) {
    throw new Error('Productivity card element is required for A3 PDF export.');
  }

  // 1. Capture full unconstrained chart/report to high-resolution image
  const { canvas, dataUri, base64, fullWidth, finalHeight } = await captureFullProductivityChartToImage(cardElement, {
    isDark,
    exportHeader,
    filterValues
  });

  // 2. Initialize jsPDF in A3 Landscape (420 x 297 mm)
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a3',
    compress: true
  });

  const pageWidth = 420; // A3 width in mm
  const pageHeight = 297; // A3 height in mm
  const marginX = 12; // 12 mm horizontal margin
  const marginY = 12; // 12 mm vertical margin

  const printableWidth = pageWidth - marginX * 2; // 396 mm
  const printableHeight = pageHeight - marginY * 2; // 273 mm

  const imgWidth = canvas.width;
  const imgHeight = canvas.height;

  // 3. Proportional Scaling: scale = min(printableWidth / imgWidth, printableHeight / imgHeight)
  const scale = Math.min(printableWidth / imgWidth, printableHeight / imgHeight);

  // Exact same scale factor applied to both width and height (Never stretch in X or Y)
  const renderWidth = imgWidth * scale;
  const renderHeight = imgHeight * scale;

  // 4. Center horizontally and vertically within printable area
  const renderX = marginX + (printableWidth - renderWidth) / 2;
  const renderY = marginY + (printableHeight - renderHeight) / 2;

  // 5. Place image inside single A3 page
  doc.addImage(
    dataUri,
    'PNG',
    renderX,
    renderY,
    renderWidth,
    renderHeight,
    undefined,
    'FAST'
  );

  const cleanProj = (projectName || 'Project').replace(/[^a-zA-Z0-9_-]/g, '_');
  const cleanTitle = (title || 'Monthly_Productivity').replace(/[^a-zA-Z0-9_-]/g, '_');
  const cleanView = (viewModeLabel || 'Report').replace(/[^a-zA-Z0-9_-]/g, '_');
  const filename = customFilename || `${cleanProj}_${cleanTitle}_${cleanView}_A3.pdf`;

  const pdfDataUri = doc.output('datauristring');
  const pdfBase64 = pdfDataUri.split(',')[1] || '';

  return {
    doc,
    canvas,
    dataUri,
    imageBase64: base64,
    pdfBase64,
    filename,
    pageWidth,
    pageHeight,
    renderWidth,
    renderHeight,
    renderX,
    renderY,
    scale,
    fullWidth,
    finalHeight
  };
}

/**
 * Authoritative Monthly Productivity PDF generator.
 * Ensures identical output, file naming, header metadata, and dynamic filter representation.
 */
export async function generateMonthlyProductivityPDF({
  cardElement,
  projectName = 'Project',
  fromDate = '',
  toDate = '',
  selectedUser = 'ALL',
  userLabel = 'All Users',
  selectedCategory = 'all',
  categoryLabel = 'All Categories',
  selectedMetric = 'all',
  metricLabel = 'All Metrics',
  chartView = 'productivity',
  summaryViewMode = 'month_wise',
  currentActivityLabel = 'Engg Released ISO',
  isDark = false
}) {
  if (!cardElement) {
    throw new Error('Productivity card element is required for export.');
  }

  // 1. Fresh local timestamp generated at export time: DD-MMM-YYYY • hh:mm:ss A
  const ts = formatExportDateTime(new Date());

  // 2. Format dynamic filesystem-safe filename: Monthly_Productivity_<ProjectName>_<Date>_<Time>.pdf
  const cleanProj = (projectName || 'Project').trim().replace(/[/\\?%*:|"<>]/g, '').replace(/\s+/g, '_');
  const filename = `Monthly_Productivity_${cleanProj}_${ts.fileDate}_${ts.fileTime}.pdf`;

  const viewModeLabel = summaryViewMode === 'user_wise' ? 'User Wise' : 'Month Wise';
  const chartTitle = (chartView === 'fmr_vs_spoolgen' || chartView === 'plan_vs_actual')
    ? 'Field Markup vs Spoolgen'
    : (summaryViewMode === 'user_wise' ? 'User Productivity' : 'Monthly Productivity');

  // 3. Delegate to proportional A3 Landscape engine with export-only header and static filter representations
  const result = await generateProductivityA3Pdf({
    cardElement,
    projectName: cleanProj,
    title: chartTitle,
    viewModeLabel,
    customFilename: filename,
    isDark,
    exportHeader: {
      projectName: cleanProj,
      generatedDateTime: ts.display,
      currentActivityLabel,
      viewModeLabel,
      fromDate,
      toDate,
      userLabel,
      categoryLabel,
      metricLabel
    },
    filterValues: {
      fromDate,
      toDate,
      userLabel,
      categoryLabel,
      metricLabel
    }
  });

  return {
    ...result,
    filename,
    projectName: cleanProj,
    dateStr: ts.date,
    timeStr: ts.time,
    generatedDateTime: ts.display
  };
}

/**
 * Main export function: Assembles and downloads / saves the Productivity Summary PDF in ONE A3 Landscape page
 */
export async function exportProductivitySummaryPdf(params = {}) {
  // If cardElement is supplied, use the full visual A3 Landscape capture engine!
  const cardElement = params.cardElement || (params.chartContainerElement?.closest ? params.chartContainerElement.closest('.fade-in > div') : null);
  if (cardElement) {
    const isDark = Boolean(params.isDark);
    const viewModeLabel = params.summaryViewMode === 'user_wise' ? 'User_Wise' : (params.isSingleDate ? 'Daily' : 'Month_Wise');
    const title = params.summaryViewMode === 'user_wise' ? `${params.summaryGroupingHeader || 'User'}_Productivity` : (params.isSingleDate ? 'Daily_Productivity' : 'Monthly_Productivity');

    const result = await generateProductivityA3Pdf({
      cardElement,
      projectName: params.projectName || 'Project',
      title,
      viewModeLabel,
      isDark
    });

    if (params.returnBase64) {
      return { success: true, base64: result.pdfBase64, doc: result.doc, filename: result.filename };
    }

    if (typeof window !== 'undefined' && window.electronAPI?.saveExportFile) {
      try {
        const saveRes = await window.electronAPI.saveExportFile({
          defaultName: result.filename,
          extension: 'pdf',
          base64Data: result.pdfBase64
        });
        return { success: !saveRes?.canceled, filename: result.filename, filePath: saveRes?.filePath };
      } catch (e) {
        console.warn('Electron save fallback:', e);
      }
    }

    result.doc.save(result.filename);
    return { success: true, filename: result.filename, doc: result.doc };
  }

  const {
    chartContainerElement,
    projectName = '',
    currentActivityLabel = 'Engg Released ISO',
    categoryFilter = 'all',
    summaryViewMode = 'month_wise',
    summaryGroupingHeader = 'Month',
    activeSummaryData = [],
    isSingleDate = false,
    singleDateDisplay = '',
    fromDate = '',
    toDate = '',
    selectedUser = 'ALL',
    metricFilter = 'all',
    totalPcfs = 0,
    totalSheets = 0,
    totalInchDia = 0,
    totalUsers = '-',
    avgPcfs = null,
    avgSheets = null,
    avgInchDia = null,
    avgUsers = null,
    isUserColAvailable = true,
    returnBase64 = false
  } = params;
  // A3 Landscape dimensions in mm (420 x 297 mm)
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a3',
    compress: true
  });

  const pageWidth = 420;
  const pageHeight = 297;
  const marginX = 16;
  const contentWidth = pageWidth - marginX * 2; // 388 mm
  let currentY = 12;

  // 1. TOP BRANDING BAR (Cyan to Blue Gradient Accent)
  doc.setFillColor(6, 182, 212); // #06B6D4
  doc.rect(marginX, currentY, contentWidth * 0.45, 2.4, 'F');
  doc.setFillColor(37, 99, 235); // #2563EB
  doc.rect(marginX + contentWidth * 0.45, currentY, contentWidth * 0.55, 2.4, 'F');
  currentY += 6;

  // 2. REPORT HEADER: CPSC & Document Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(15, 23, 42); // #0F172A
  doc.text('CPSC', marginX, currentY + 4.5);

  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139); // #64748B
  doc.text('CENTRAL PIPING SUPPORT CENTER', marginX + 26, currentY + 4.2);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(37, 99, 235); // #2563EB
  doc.text('Productivity Analytics', pageWidth - marginX, currentY + 4.2, { align: 'right' });

  currentY += 9;

  // Divider line
  doc.setDrawColor(226, 232, 240); // #E2E8F0
  doc.setLineWidth(0.4);
  doc.line(marginX, currentY, pageWidth - marginX, currentY);
  currentY += 4.5;

  // 3. METADATA CONTEXT CARD
  const metaBoxHeight = 16;
  doc.setFillColor(248, 250, 252); // #F8FAFC
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.roundedRect(marginX, currentY, contentWidth, metaBoxHeight, 2, 2, 'FD');

  const col1X = marginX + 6;
  const col2X = marginX + 104;
  const col3X = marginX + 202;
  const col4X = marginX + 300;
  const row1Y = currentY + 5.5;
  const row2Y = currentY + 11.5;

  const viewModeLabel = summaryViewMode === 'user_wise' ? 'User Wise' : 'Month Wise';
  const userFilterDisplay = selectedUser && selectedUser !== 'ALL' ? selectedUser : 'All Users';
  const dateRangeDisplay = isSingleDate
    ? (singleDateDisplay || fromDate || 'Selected Date')
    : `${fromDate || 'Start'} \u2192 ${toDate || 'End'}`;

  const categoryLabel = categoryFilter && categoryFilter !== 'all'
    ? (categoryFilter.charAt(0).toUpperCase() + categoryFilter.slice(1))
    : 'All Categories';

  const metricLabelMap = {
    all: 'All Metrics',
    pcfs: 'PCF Files',
    sheets: 'ISO Sheets',
    inch_dia: 'InchDia',
    users: 'Users'
  };
  const metricLabel = metricLabelMap[metricFilter] || 'All Metrics';

  doc.setFontSize(8.5);

  // Column 1: Project & Activity
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text('Project:', col1X, row1Y);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(String(projectName || 'N/A'), col1X + 16, row1Y);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text('Activity:', col1X, row2Y);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(String(currentActivityLabel || 'Engg Released ISO'), col1X + 16, row2Y);

  // Column 2: Category & Metric
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text('Category:', col2X, row1Y);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(categoryFilter && categoryFilter !== 'all' ? 142 : 15, categoryFilter && categoryFilter !== 'all' ? 68 : 23, categoryFilter && categoryFilter !== 'all' ? 173 : 42);
  doc.text(categoryLabel, col2X + 18, row1Y);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text('Metric:', col2X, row2Y);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(metricLabel, col2X + 18, row2Y);

  // Column 3: Date Range & User Filter
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text(isSingleDate ? 'Date:' : 'Date Range:', col3X, row1Y);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(dateRangeDisplay, col3X + (isSingleDate ? 12 : 22), row1Y);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text('User Filter:', col3X, row2Y);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(userFilterDisplay, col3X + 20, row2Y);

  // Column 4: View Mode & Generated
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text('View Mode:', col4X, row1Y);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(37, 99, 235);
  doc.text(viewModeLabel, col4X + 20, row1Y);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text('Generated:', col4X, row2Y);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text(formatGeneratedTimestamp(), col4X + 20, row2Y);

  currentY += metaBoxHeight + 5;

  // 4. SECTION TITLE & SUBTITLE
  const chartTitle = summaryViewMode === 'user_wise'
    ? `${summaryGroupingHeader} Productivity`
    : (isSingleDate ? 'Daily Productivity Summary' : 'Monthly Productivity Summary');

  const baseSubtitle = isSingleDate
    ? (singleDateDisplay || fromDate)
    : (summaryViewMode === 'user_wise' ? 'User-wise PCFs • Sheets • InchDia • Users' : 'Month-wise PCFs • Sheets • InchDia • Users');
  const chartSubtitle = `${baseSubtitle}${currentActivityLabel ? ` — ${currentActivityLabel}` : ''}${categoryFilter && categoryFilter !== 'all' ? ` • ${categoryLabel}` : ''}${metricFilter !== 'all' ? ` • ${metricLabel}` : ''}`;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text(chartTitle, marginX, currentY);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(chartSubtitle, marginX, currentY + 4.5);

  currentY += 8;

  // 5. CAPTURE & EMBED 3D CHART IMAGE
  const chartImgResult = await captureChartSvgToPng(chartContainerElement, 2.5);
  let chartHeightDrawn = 0;

  // On A3 Landscape (total height 297mm), allocate ~125mm for the 3D chart
  const maxChartHeight = 125;

  if (chartImgResult && chartImgResult.dataUrl) {
    const computedHeight = Math.min(maxChartHeight, contentWidth / chartImgResult.aspectRatio);
    chartHeightDrawn = Math.max(65, computedHeight);

    // Clean white corporate border & canvas card around chart
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.roundedRect(marginX, currentY, contentWidth, chartHeightDrawn, 2, 2, 'S');

    doc.addImage(
      chartImgResult.dataUrl,
      'PNG',
      marginX + 0.5,
      currentY + 0.5,
      contentWidth - 1,
      chartHeightDrawn - 1,
      undefined,
      'FAST'
    );
    currentY += chartHeightDrawn + 3.5;
  } else {
    doc.setFillColor(248, 250, 252);
    doc.rect(marginX, currentY, contentWidth, 50, 'F');
    doc.setFontSize(10);
    doc.setTextColor(100, 116, 139);
    doc.text('Productivity 3D Chart Analytics', marginX + contentWidth / 2, currentY + 25, { align: 'center' });
    currentY += 53;
  }

  // 6. CHART LEGEND (Directly below Chart)
  // Exact Series Colors:
  // No. of PCFs = Purple #9333EA [147, 51, 234]
  // No. of ISO Sheets = Blue #3B82F6 [59, 130, 246]
  // Sum of InchDia = Red/Coral #EF5350 [239, 83, 80]
  // No. of Users = Green #57B76A [87, 183, 106]
  const legendY = currentY;
  const allLegendItems = [
    { key: 'pcfs', label: 'No. of PCFs', color: [147, 51, 234] },
    { key: 'sheets', label: 'No. of ISO Sheets', color: [59, 130, 246] },
    { key: 'inch_dia', label: 'Sum of InchDia', color: [239, 83, 80] },
    { key: 'users', label: 'No. of Users', color: [87, 183, 106] }
  ];

  const legendItems = (!metricFilter || metricFilter === 'all')
    ? allLegendItems
    : allLegendItems.filter(item => item.key === metricFilter);

  let legendStartX = marginX + (contentWidth - legendItems.length * 60) / 2;
  legendItems.forEach((item) => {
    doc.setFillColor(item.color[0], item.color[1], item.color[2]);
    doc.roundedRect(legendStartX, legendY, 3.6, 3.6, 0.8, 0.8, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(item.label, legendStartX + 5.5, legendY + 2.8);
    legendStartX += 60;
  });

  currentY += 7.5;

  // 7. EXCEL-STYLE CHART DATA TABLE (All 4 metrics + Total + Average on ONE A3 page)
  const tableHeaders = [
    summaryGroupingHeader,
    ...activeSummaryData.map((d) => d.label || d.month || d.user || '-'),
    'Total',
    'Average'
  ];

  const allTableRows = [
    // Row 0: No. of PCFs (Purple #9333EA)
    {
      key: 'pcfs',
      row: [
        'No. of PCFs',
        ...activeSummaryData.map((d) => (d.pcfs !== null && d.pcfs !== undefined ? formatPdfNumber(d.pcfs, 0) : '-')),
        formatPdfNumber(totalPcfs, 0),
        avgPcfs !== null && avgPcfs !== undefined ? formatPdfNumber(avgPcfs, 0) : '-'
      ]
    },
    // Row 1: No. of ISO Sheets (Blue #3B82F6)
    {
      key: 'sheets',
      row: [
        'No. of ISO Sheets',
        ...activeSummaryData.map((d) => (d.sheets !== null && d.sheets !== undefined ? formatPdfNumber(d.sheets, 0) : '-')),
        formatPdfNumber(totalSheets, 0),
        avgSheets !== null && avgSheets !== undefined ? formatPdfNumber(avgSheets, 0) : '-'
      ]
    },
    // Row 2: Sum of InchDia (Red / Coral #EF5350)
    {
      key: 'inch_dia',
      row: [
        'Sum of InchDia',
        ...activeSummaryData.map((d) => (d.inch_dia !== null && d.inch_dia !== undefined ? formatPdfNumber(d.inch_dia, 2) : '-')),
        formatPdfNumber(totalInchDia, 2),
        avgInchDia !== null && avgInchDia !== undefined ? formatPdfNumber(avgInchDia, 2) : '-'
      ]
    },
    // Row 3: No. of Users (Green #57B76A)
    {
      key: 'users',
      row: [
        'No. of Users',
        ...activeSummaryData.map((d) => {
          if (!isUserColAvailable) return '-';
          if (summaryViewMode === 'user_wise') return '1';
          return d.users !== null && d.users !== undefined ? formatPdfNumber(d.users, 0) : '-';
        }),
        !isUserColAvailable ? '-' : formatPdfNumber(totalUsers, 0),
        !isUserColAvailable ? '-' : (summaryViewMode === 'user_wise' ? '1' : (avgUsers !== null && avgUsers !== undefined ? formatPdfNumber(avgUsers, 1) : '-'))
      ]
    }
  ];

  const tableBody = (!metricFilter || metricFilter === 'all')
    ? allTableRows.map(r => r.row)
    : allTableRows.filter(r => r.key === metricFilter).map(r => r.row);

  // Column widths for AutoTable
  const metricColWidth = 42;
  const totalColWidth = 30;
  const avgColWidth = 30;
  const numDataCols = activeSummaryData.length;
  const remainingForData = contentWidth - metricColWidth - totalColWidth - avgColWidth;
  const dynamicColWidth = numDataCols > 0 ? Math.max(16, remainingForData / numDataCols) : 30;

  const totalColIdx = tableHeaders.length - 2;
  const avgColIdx = tableHeaders.length - 1;

  autoTable(doc, {
    startY: currentY,
    head: [tableHeaders],
    body: tableBody,
    theme: 'grid',
    margin: { left: marginX, right: marginX, bottom: 10 },
    styles: {
      fontSize: 8,
      cellPadding: 2.2,
      lineColor: [226, 232, 240],
      lineWidth: 0.25,
      font: 'helvetica',
      textColor: [15, 23, 42]
    },
    headStyles: {
      fillColor: [15, 23, 42], // Dark Navy #0F172A
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      halign: 'center',
      fontSize: 8,
      valign: 'middle'
    },
    columnStyles: {
      0: {
        cellWidth: metricColWidth,
        fontStyle: 'bold',
        halign: 'left',
        fillColor: [248, 250, 252]
      }
    },
    didParseCell: (data) => {
      // Metric header cell
      if (data.section === 'head' && data.column.index === 0) {
        data.cell.styles.halign = 'left';
      }

      // Total and Average headers & body styling
      if (data.column.index === totalColIdx || data.column.index === avgColIdx) {
        data.cell.styles.fontStyle = 'bold';
        if (data.section === 'head') {
          data.cell.styles.fillColor = [30, 41, 59];
        }
        if (data.section === 'body') {
          data.cell.styles.halign = 'right';
          // Metric subtle background & text colors matching Requirement 26
          if (data.row.index === 0) {
            data.cell.styles.fillColor = data.column.index === totalColIdx ? [250, 245, 255] : [253, 250, 255];
            data.cell.styles.textColor = [147, 51, 234]; // Purple #9333EA
          } else if (data.row.index === 1) {
            data.cell.styles.fillColor = data.column.index === totalColIdx ? [239, 246, 255] : [245, 250, 255];
            data.cell.styles.textColor = [59, 130, 246]; // Blue #3B82F6
          } else if (data.row.index === 2) {
            data.cell.styles.fillColor = data.column.index === totalColIdx ? [254, 242, 242] : [255, 247, 247];
            data.cell.styles.textColor = [239, 83, 80]; // Red/Coral #EF5350
          } else if (data.row.index === 3) {
            data.cell.styles.fillColor = data.column.index === totalColIdx ? [240, 253, 244] : [246, 254, 248];
            data.cell.styles.textColor = [87, 183, 106]; // Green #57B76A
          }
        }
      } else if (data.section === 'body' && data.column.index > 0) {
        data.cell.styles.halign = 'right';
      }

      // Metric specific text coloring for Row 0 label (Metric column)
      if (data.section === 'body' && data.column.index === 0) {
        const text = String(data.cell.raw || '');
        if (text.includes('PCFs')) {
          data.cell.styles.textColor = [147, 51, 234]; // Purple
        } else if (text.includes('Sheets')) {
          data.cell.styles.textColor = [59, 130, 246]; // Blue
        } else if (text.includes('InchDia')) {
          data.cell.styles.textColor = [239, 83, 80]; // Red
        } else if (text.includes('Users')) {
          data.cell.styles.textColor = [87, 183, 106]; // Green
        }
      }
    },
    didDrawPage: () => {
      // Footer on A3 page
      const footerY = pageHeight - 6;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(148, 163, 184); // #94A3B8

      doc.text(
        'Smart Tracking Scope & Progress Engine • Central Piping Support Center (CPSC)',
        marginX,
        footerY
      );

      doc.text(
        'Page 1 of 1',
        pageWidth - marginX,
        footerY,
        { align: 'right' }
      );
    }
  });

  // 8. GENERATE DYNAMIC FILENAME
  const filename = generateProductivityPdfFilename({
    projectName,
    activityLabel: currentActivityLabel,
    isUserWise: summaryViewMode === 'user_wise',
    isSingleDate,
    singleDate: singleDateDisplay,
    fromDate,
    toDate
  });

  // 9. RETURN BASE64 FOR EMAIL OR SAVE FILE (Electron Native Save Dialog vs Web Browser Download)
  if (returnBase64) {
    const dataUri = doc.output('datauristring');
    const base64Data = dataUri.split(',')[1] || '';
    return { success: true, filename, base64: base64Data, dataUri, doc };
  }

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

  // Browser standard download
  doc.save(filename);
  return { success: true, filename };
}

/**
 * Export Field Markup Received vs Spoolgen Completed Month Wise InchDia PDF
 */
export async function exportFieldMarkupVsSpoolgenPdf(params = {}) {
  const cardElement = params.cardElement || (params.chartContainerElement?.closest ? params.chartContainerElement.closest('.fade-in > div') : null);
  if (cardElement) {
    const isDark = Boolean(params.isDark);
    const title = params.activityName ? `${params.activityName}_Field_Markup_vs_Spoolgen` : 'Field_Markup_vs_Spoolgen';

    const result = await generateProductivityA3Pdf({
      cardElement,
      projectName: params.projectName || 'Project',
      title,
      viewModeLabel: 'Month_Wise',
      isDark
    });

    if (params.returnBase64) {
      return { success: true, base64: result.pdfBase64, doc: result.doc, filename: result.filename };
    }

    if (typeof window !== 'undefined' && window.electronAPI?.saveExportFile) {
      try {
        const saveRes = await window.electronAPI.saveExportFile({
          defaultName: result.filename,
          extension: 'pdf',
          base64Data: result.pdfBase64
        });
        return { success: !saveRes?.canceled, filename: result.filename, filePath: saveRes?.filePath };
      } catch (e) {
        console.warn('Electron save fallback:', e);
      }
    }

    result.doc.save(result.filename);
    return { success: true, filename: result.filename, doc: result.doc };
  }

  const {
    chartContainerElement,
    projectName = '',
    fromDate = '',
    toDate = '',
    categoryFilter = 'all',
    data = [],
    planVsActualData = [],
    totalFieldMarkup = 0,
    totalSpoolgen = 0,
    totalActual = 0,
    totalPlan = null,
    activityName = '',
    activity = '',
    returnBase64 = false
  } = params;
  const chartData = data && data.length > 0 ? data : planVsActualData;
  const fmrTotal = totalFieldMarkup || totalPlan || 0;
  const spoolTotal = totalSpoolgen || totalActual || 0;
  const displayTitle = activityName ? `${activityName} - Month Wise InchDia` : 'Field Markup Received vs Spoolgen Completed - Month Wise InchDia';

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a3',
    compress: true
  });

  const pageWidth = 420;
  const pageHeight = 297;
  const marginX = 16;
  const contentWidth = pageWidth - marginX * 2; // 388 mm
  let currentY = 12;

  // 1. TOP BRANDING BAR (Orange & Blue Accent)
  doc.setFillColor(249, 115, 22); // #F97316 (Orange)
  doc.rect(marginX, currentY, contentWidth * 0.45, 2.4, 'F');
  doc.setFillColor(37, 99, 235); // #2563EB (Blue)
  doc.rect(marginX + contentWidth * 0.45, currentY, contentWidth * 0.55, 2.4, 'F');
  currentY += 6;

  // 2. REPORT HEADER: CPSC & Document Title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(15, 23, 42); // #0F172A
  doc.text('CPSC', marginX, currentY + 4.5);

  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139); // #64748B
  doc.text('CENTRAL PIPING SUPPORT CENTER', marginX + 26, currentY + 4.2);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(2, 132, 199); // #0284C7
  doc.text('Field Markup vs Spoolgen Analytics', pageWidth - marginX, currentY + 4.2, { align: 'right' });

  currentY += 9;

  // Divider line
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.4);
  doc.line(marginX, currentY, pageWidth - marginX, currentY);
  currentY += 4.5;

  // 3. METADATA CONTEXT CARD
  const metaBoxHeight = 16;
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.roundedRect(marginX, currentY, contentWidth, metaBoxHeight, 2, 2, 'FD');

  const col1X = marginX + 6;
  const col2X = marginX + 104;
  const col3X = marginX + 202;
  const col4X = marginX + 300;
  const row1Y = currentY + 5.5;
  const row2Y = currentY + 11.5;

  const dateRangeDisplay = `${fromDate || 'Start'} \u2192 ${toDate || 'End'}`;
  const categoryLabel = categoryFilter && categoryFilter !== 'all'
    ? (categoryFilter.charAt(0).toUpperCase() + categoryFilter.slice(1))
    : 'All Categories';

  doc.setFontSize(8.5);

  // Column 1: Project & Activity
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text('Project:', col1X, row1Y);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(String(projectName || 'N/A'), col1X + 16, row1Y);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text('Activity:', col1X, row2Y);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text('Field Markup vs Spoolgen', col1X + 16, row2Y);

  // Column 2: Category & Metric
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text('Category:', col2X, row1Y);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(categoryLabel, col2X + 18, row1Y);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text('Metric:', col2X, row2Y);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text('InchDia', col2X + 18, row2Y);

  // Column 3: Date Range & Grouping
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text('Date Range:', col3X, row1Y);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(dateRangeDisplay, col3X + 22, row1Y);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text('Grouping:', col3X, row2Y);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text('Month Wise', col3X + 22, row2Y);

  // Column 4: View Mode & Generated
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text('View Mode:', col4X, row1Y);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(37, 99, 235);
  doc.text('Field Markup vs Spoolgen', col4X + 20, row1Y);

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.text('Generated:', col4X, row2Y);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(71, 85, 105);
  doc.text(formatGeneratedTimestamp(), col4X + 20, row2Y);

  currentY += metaBoxHeight + 5;

  // 4. SECTION TITLE & SUBTITLE
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(15, 23, 42);
  doc.text(displayTitle, marginX, currentY);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(`${projectName || 'Current Project'} \u2022 ${dateRangeDisplay}`, marginX, currentY + 4.5);

  currentY += 8;

  // 5. CAPTURE & EMBED CHART IMAGE
  const chartImgResult = await captureChartSvgToPng(chartContainerElement, 2.5);
  let chartHeightDrawn = 0;
  const maxChartHeight = 125;

  if (chartImgResult && chartImgResult.dataUrl) {
    const computedHeight = Math.min(maxChartHeight, contentWidth / chartImgResult.aspectRatio);
    chartHeightDrawn = Math.max(65, computedHeight);

    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.roundedRect(marginX, currentY, contentWidth, chartHeightDrawn, 2, 2, 'S');

    doc.addImage(
      chartImgResult.dataUrl,
      'PNG',
      marginX + 0.5,
      currentY + 0.5,
      contentWidth - 1,
      chartHeightDrawn - 1,
      undefined,
      'FAST'
    );
    currentY += chartHeightDrawn + 3.5;
  } else {
    doc.setFillColor(248, 250, 252);
    doc.rect(marginX, currentY, contentWidth, 50, 'F');
    doc.setFontSize(10);
    doc.setTextColor(100, 116, 139);
    doc.text(displayTitle, marginX + contentWidth / 2, currentY + 25, { align: 'center' });
    currentY += 53;
  }

  // 6. CHART LEGEND
  const legendY = currentY;
  const legendItems = activityName ? [
    { label: activityName, color: [139, 92, 246], isLine: false },
    { label: `${activityName} (Cumulative)`, color: [139, 92, 246], isLine: true }
  ] : [
    { label: 'Field Markup Received', color: [249, 115, 22], isLine: false },
    { label: 'Spoolgen Completed', color: [2, 132, 199], isLine: false },
    { label: 'Field Markup Received (Cumulative)', color: [249, 115, 22], isLine: true },
    { label: 'Spoolgen Completed (Cumulative)', color: [37, 99, 235], isLine: true }
  ];

  let legendStartX = marginX + (contentWidth - legendItems.length * 85) / 2;
  legendItems.forEach((item) => {
    if (item.isLine) {
      doc.setDrawColor(item.color[0], item.color[1], item.color[2]);
      doc.setLineWidth(0.8);
      doc.line(legendStartX, legendY + 1.8, legendStartX + 7, legendY + 1.8);
      doc.setFillColor(item.color[0], item.color[1], item.color[2]);
      doc.circle(legendStartX + 3.5, legendY + 1.8, 1, 'F');
    } else {
      doc.setFillColor(item.color[0], item.color[1], item.color[2]);
      doc.roundedRect(legendStartX, legendY, 3.6, 3.6, 0.8, 0.8, 'F');
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text(item.label, legendStartX + 9, legendY + 2.8);
    legendStartX += 85;
  });

  currentY += 7.5;

  // 7. DATA TABLE
  const tableHeaders = [
    'Activity / Metric',
    ...chartData.map(d => d.label || d.month || '-'),
    'Total'
  ];

  const tableBody = activityName ? [
    [
      activityName,
      ...chartData.map(d => formatPdfNumber(d.monthly_inchdia ?? d.field_markup ?? d.spoolgen ?? 0, 2)),
      formatPdfNumber(fmrTotal || spoolTotal, 2)
    ],
    [
      `${activityName} (Cumulative)`,
      ...chartData.map(d => formatPdfNumber(d.cumulative_inchdia ?? d.field_markup_cumulative ?? d.spoolgen_cumulative ?? 0, 2)),
      formatPdfNumber(fmrTotal || spoolTotal, 2)
    ]
  ] : [
    // Row 0: Field Markup Received
    [
      'Field Markup Received',
      ...chartData.map(d => formatPdfNumber(d.field_markup ?? d.plan ?? 0, 2)),
      formatPdfNumber(fmrTotal, 2)
    ],
    // Row 1: Spoolgen Completed
    [
      'Spoolgen Completed',
      ...chartData.map(d => formatPdfNumber(d.spoolgen ?? d.actual ?? 0, 2)),
      formatPdfNumber(spoolTotal, 2)
    ],
    // Row 2: Field Markup Received (Cumulative)
    [
      'Field Markup Received (Cumulative)',
      ...chartData.map(d => formatPdfNumber(d.field_markup_cumulative ?? d.planCumulative ?? 0, 2)),
      formatPdfNumber(fmrTotal, 2)
    ],
    // Row 3: Spoolgen Completed (Cumulative)
    [
      'Spoolgen Completed (Cumulative)',
      ...chartData.map(d => formatPdfNumber(d.spoolgen_cumulative ?? d.actualCumulative ?? 0, 2)),
      formatPdfNumber(spoolTotal, 2)
    ]
  ];

  const totalColIdx = tableHeaders.length - 1;

  autoTable(doc, {
    startY: currentY,
    head: [tableHeaders],
    body: tableBody,
    theme: 'grid',
    margin: { left: marginX, right: marginX, bottom: 10 },
    styles: {
      fontSize: 8,
      cellPadding: 2.5,
      lineColor: [226, 232, 240],
      lineWidth: 0.25,
      font: 'helvetica',
      textColor: [15, 23, 42]
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      halign: 'center',
      fontSize: 8,
      valign: 'middle'
    },
    columnStyles: {
      0: {
        cellWidth: 62,
        fontStyle: 'bold',
        halign: 'left',
        fillColor: [248, 250, 252]
      }
    },
    didParseCell: (cellData) => {
      if (cellData.section === 'head' && cellData.column.index === 0) {
        cellData.cell.styles.halign = 'left';
      }
      if (cellData.column.index === totalColIdx) {
        cellData.cell.styles.fontStyle = 'bold';
        if (cellData.section === 'head') {
          cellData.cell.styles.fillColor = [30, 41, 59];
        }
        if (cellData.section === 'body') {
          cellData.cell.styles.halign = 'right';
          if (cellData.row.index === 0 || cellData.row.index === 2) {
            cellData.cell.styles.fillColor = [255, 247, 237];
            cellData.cell.styles.textColor = [234, 88, 12]; // Orange
          } else {
            cellData.cell.styles.fillColor = [240, 249, 255];
            cellData.cell.styles.textColor = [2, 132, 199]; // Blue
          }
        }
      } else if (cellData.section === 'body' && cellData.column.index > 0) {
        cellData.cell.styles.halign = 'right';
      }

      if (cellData.section === 'body' && cellData.column.index === 0) {
        if (cellData.row.index === 0 || cellData.row.index === 2) {
          cellData.cell.styles.textColor = [234, 88, 12];
        } else {
          cellData.cell.styles.textColor = [2, 132, 199];
        }
      }
    },
    didDrawPage: () => {
      const footerY = pageHeight - 6;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(148, 163, 184);

      doc.text(
        'Smart Tracking Scope & Progress Engine • Central Piping Support Center (CPSC)',
        marginX,
        footerY
      );

      doc.text(
        'Page 1 of 1',
        pageWidth - marginX,
        footerY,
        { align: 'right' }
      );
    }
  });

  // 8. GENERATE DYNAMIC FILENAME
  const sanitize = (str) =>
    (str || '')
      .toString()
      .replace(/[/\\?%*:|"<>]/g, '')
      .trim()
      .replace(/\s+/g, '_');

  const proj = sanitize(projectName || 'Project');
  const from = sanitize(fromDate || 'Start');
  const to = sanitize(toDate || 'End');
  const filename = `${proj}_Field_Markup_vs_Spoolgen_${from}_to_${to}.pdf`;

  // 9. RETURN BASE64 FOR EMAIL OR SAVE FILE
  if (returnBase64) {
    const dataUri = doc.output('datauristring');
    const base64Data = dataUri.split(',')[1] || '';
    return { success: true, filename, base64: base64Data, dataUri, doc };
  }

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

// Keep exportPlanVsActualPdf alias for backwards compatibility
export const exportPlanVsActualPdf = exportFieldMarkupVsSpoolgenPdf;
