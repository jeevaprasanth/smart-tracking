/**
 * Smart Tracking Desktop Export Utilities
 * Supports: Excel (.xlsx / .csv), CSV (.csv), PDF (.pdf), PNG (.png)
 */

export function exportDataToCsv(headers, rows, filename = 'Smart_Tracking_Analytics.csv') {
  const escapeCsv = (val) => {
    if (val === null || val === undefined) return '""';
    const str = String(val).replace(/"/g, '""');
    return `"${str}"`;
  };

  const headerRow = headers.map(h => escapeCsv(h.label || h.key || h)).join(',');
  const dataRows = rows.map(r => {
    return headers.map(h => {
      const key = h.key || h;
      return escapeCsv(r[key]);
    }).join(',');
  });

  const csvContent = [headerRow, ...dataRows].join('\r\n');

  if (window.electronAPI?.saveExportFile) {
    return window.electronAPI.saveExportFile({
      defaultName: filename,
      extension: 'csv',
      content: csvContent
    });
  }

  // Web fallback
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
  return Promise.resolve({ canceled: false });
}

export async function exportDashboardPdf(title = 'Smart_Tracking_Dashboard_Report') {
  if (window.electronAPI?.exportPdf) {
    return await window.electronAPI.exportPdf({ title });
  }
  window.print();
  return { canceled: false };
}

export async function exportDashboardPng() {
  if (window.electronAPI?.capturePagePng) {
    return await window.electronAPI.capturePagePng();
  }
  return { canceled: true };
}
