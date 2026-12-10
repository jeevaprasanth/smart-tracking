/**
 * Standardize formatted percentage display:
 * - Whole numbers (e.g., 100, 100.0, 95.0, 80.0, 0.0) render without trailing ".0" (e.g., "100%", "95%", "80%").
 * - Non-whole decimals preserve precision (e.g., "99.5%", "87.25%", "76.8%").
 */
export function formatPercentage(val, { decimals = 1, includeSymbol = true, fallback = '-' } = {}) {
  if (val === null || val === undefined || val === '' || val === '-' || val === 'N/A') {
    return val === 'N/A' ? 'N/A' : fallback;
  }
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  const fixed = num.toFixed(decimals);
  const parsed = Number(fixed);
  const formatted = parsed % 1 === 0 ? String(parsed) : fixed;
  return includeSymbol ? `${formatted}%` : formatted;
}

/**
 * Normalize pre-formatted percentage text so whole-number trailing ".0" / ".00" is removed
 * (e.g., "100.0%" -> "100%", "95.0%" -> "95%", "80.0%" -> "80%") while meaningful decimals remain intact.
 */
export function normalizePercentageString(pctText) {
  if (pctText === null || pctText === undefined) return '-';
  const raw = String(pctText);
  return raw.replace(/\b(\d+)\.0+(?=%|\s|$)/g, '$1');
}
