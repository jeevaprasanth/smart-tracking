import React, { useState, useRef, useEffect } from 'react';
import { Edit2, Table2, Calendar, ChevronDown, Search, CheckSquare, Square, X, Download, Loader2 } from 'lucide-react';
import { getCurrentFormattedDate } from '../utils/dateTime.js';
import EditScopeModal from './EditScopeModal.jsx';
import Toast from './Toast.jsx';
import {
  generateDprPDF,
  formatDprDate
} from '../utils/emailExportService.js';
import { formatPercentage } from '../utils/formatters.js';

export function formatIndianNumber(val, options = {}) {
  if (val === undefined || val === null || val === '') return '-';
  const s = String(val).trim().toLowerCase();
  if (['none', 'null', 'undefined', 'nan', '-', '--', '---', 'n/a', '(blank)'].includes(s)) return '-';
  const num = Number(val);
  if (isNaN(num)) return '-';
  const rounded = Math.round(num);
  if (num === 0 || rounded === 0) return options.blankZero ? '' : '0';
  return rounded.toLocaleString('en-IN');
}

const formatDprCellNumber = (val) => formatIndianNumber(val, { blankZero: true });

export function formatToDDMMMYYYY(dateStrOrObj) {
  if (!dateStrOrObj) return '-';
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  if (typeof dateStrOrObj === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateStrOrObj.trim())) {
    const [y, m, d] = dateStrOrObj.trim().split('-');
    const mIdx = parseInt(m, 10) - 1;
    return `${d}-${months[mIdx] || m}-${y}`;
  }
  const d = new Date(dateStrOrObj);
  if (isNaN(d.getTime())) return String(dateStrOrObj);
  const day = String(d.getDate()).padStart(2, '0');
  const month = months[d.getMonth()];
  const year = d.getFullYear();
  return `${day}-${month}-${year}`;
}

export default function DprReportTable({
  projectName,
  activities,
  totalScope,
  manualAgScope,
  manualUgScope,
  manualTotalScope,
  excelAgScope,
  excelUgScope,
  excelTotalScope,
  effectiveAgScope,
  effectiveUgScope,
  effectiveTotalScope,
  isManualOverride = false,
  onSaveManualScope,
  onResetManualScope,
  isAdmin = true,
  theme = 'light',
  dprHold = null,
  dprFieldMarkupPending = null,
  selectedDates = [],
  onDatesChange = null,
  availableDates = []
}) {
  const isDark = theme === 'dark';

  // Clean empty state if no active project is loaded
  if (!projectName || (!activities && !totalScope)) {
    return (
      <div style={{
        background: isDark ? '#0B192C' : '#FFFFFF',
        borderRadius: '16px',
        border: '1.5px dashed var(--border-color)',
        padding: '60px 24px',
        textAlign: 'center',
        margin: '20px 0'
      }}>
        <div style={{
          width: '56px',
          height: '56px',
          borderRadius: '16px',
          background: 'rgba(2, 136, 209, 0.12)',
          color: '#0288D1',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          margin: '0 auto 16px'
        }}>
          <Table2 size={28} />
        </div>
        <h3 style={{ fontSize: '18px', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 8px 0' }}>
          No Active Project Selected
        </h3>
        <p style={{ fontSize: '13px', color: 'var(--text-muted)', margin: 0, maxWidth: '400px', marginInline: 'auto' }}>
          Select or open a project dashboard to view the Daily Progress Report (DPR).
        </p>
      </div>
    );
  }

  // Single source of truth scope resolution
  const hasManualOverride = isManualOverride || (
    (manualAgScope !== null && manualAgScope !== undefined && Number(manualAgScope) >= 0) ||
    (manualUgScope !== null && manualUgScope !== undefined && Number(manualUgScope) >= 0) ||
    (manualTotalScope !== null && manualTotalScope !== undefined && Number(manualTotalScope) > 0)
  );

  const displayAgScope = effectiveAgScope !== undefined && effectiveAgScope !== null
    ? effectiveAgScope
    : (hasManualOverride ? manualAgScope : (excelAgScope ?? null));

  const displayUgScope = effectiveUgScope !== undefined && effectiveUgScope !== null
    ? effectiveUgScope
    : (hasManualOverride ? manualUgScope : (excelUgScope ?? null));

  let resolvedTotal = effectiveTotalScope !== undefined && effectiveTotalScope !== null
    ? effectiveTotalScope
    : (hasManualOverride ? manualTotalScope : (excelTotalScope ?? null));

  if (resolvedTotal === null && displayAgScope !== null && displayUgScope !== null) {
    resolvedTotal = Number(displayAgScope) + Number(displayUgScope);
  }

  const displayTotalScope = resolvedTotal;
  const isScopePersisted = displayTotalScope !== null && displayTotalScope !== undefined && Number(displayTotalScope) > 0;

  // Modal state for Edit Project Scope
  const [isModalOpen, setIsModalOpen] = useState(false);
  const handleOpenEditModal = () => setIsModalOpen(true);
  const handleCloseModal = () => setIsModalOpen(false);

  // PDF Export & DPR Table Capture Refs
  const dprContainerRef = useRef(null);
  const dprTableRef = useRef(null);
  const holdSectionRef = useRef(null);
  const fmpSectionRef = useRef(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  // Local Toast notification
  const [localToast, setLocalToast] = useState(null);
  const triggerToast = (message, type = 'info') => {
    setLocalToast({ id: Date.now(), message, type });
  };

  const handleExportPdf = async () => {
    const tableEl = dprTableRef.current;
    if (isExportingPdf || !tableEl) return;

    try {
      setIsExportingPdf(true);
      // Authoritative generateDprPDF for Export PDF
      const result = await generateDprPDF({
        tableElement: tableEl,
        projectName: projectName || 'Project',
        selectedDates,
        availableDates: allDates,
        agScope: displayAgScope,
        ugScope: displayUgScope,
        totalScope: displayTotalScope,
        reportDate: getCurrentFormattedDate(),
        isDark
      });

      if (typeof window !== 'undefined' && window.electronAPI?.saveExportFile) {
        try {
          const saveRes = await window.electronAPI.saveExportFile({
            defaultName: result.filename,
            extension: 'pdf',
            base64Data: result.pdfBase64
          });
          if (!saveRes?.canceled) {
            triggerToast('DPR PDF exported successfully.', 'success');
          }
          return;
        } catch (electronErr) {
          console.warn('[DPR Export PDF] Electron save fallback:', electronErr);
        }
      }

      result.doc.save(result.filename);
      triggerToast('DPR PDF downloaded successfully.', 'success');
    } catch (err) {
      console.error('[DPR Export PDF] Error:', err);
      triggerToast(err.message || 'Failed to export DPR PDF.', 'error');
    } finally {
      setIsExportingPdf(false);
    }
  };

  // Multi-Select DPR Filter State
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const dropdownRef = useRef(null);

  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsDropdownOpen(false);
      }
    }
    if (isDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isDropdownOpen]);

  const allDates = availableDates || [];
  const isDateFiltered = Array.isArray(selectedDates) && selectedDates.length > 0;

  let dateFilterLabel = getCurrentFormattedDate();
  if (isDateFiltered) {
    if (selectedDates.length === 1) {
      dateFilterLabel = formatDprDate(selectedDates[0]);
    } else if (allDates.length > 1 && selectedDates.length >= allDates.length) {
      dateFilterLabel = `All Dates (${selectedDates.length})`;
    } else {
      dateFilterLabel = `${selectedDates.length} Dates Selected`;
    }
  }

  const filteredDates = allDates.filter(d => {
    if (!searchQuery.trim()) return true;
    const formatted = formatToDDMMMYYYY(d).toLowerCase();
    const raw = String(d).toLowerCase();
    const q = searchQuery.trim().toLowerCase();
    return formatted.includes(q) || raw.includes(q);
  });

  const isSelected = (d) => selectedDates.includes(d);

  const toggleDate = (d) => {
    if (!onDatesChange) return;
    if (selectedDates.includes(d)) {
      onDatesChange(selectedDates.filter(x => x !== d));
    } else {
      onDatesChange([...selectedDates, d]);
    }
  };

  const removeDateChip = (e, d) => {
    e.stopPropagation();
    if (!onDatesChange) return;
    onDatesChange(selectedDates.filter(x => x !== d));
  };

  const handleSelectAll = () => {
    if (!onDatesChange) return;
    onDatesChange([...allDates]);
  };

  const handleClearAll = () => {
    if (!onDatesChange) return;
    onDatesChange([]);
  };

  // Extract AG and UG breakdowns safely for each of the 6 activities
  const getActivityData = (actKey, aliases = []) => {
    let act = activities?.[actKey];
    if (!act && aliases.length > 0) {
      for (const a of aliases) {
        if (activities?.[a]) {
          act = activities[a];
          break;
        }
      }
    }

    const isAvailable = act?.is_available !== false;
    const agUgList = act?.ag_ug_breakdown || [];
    const ug = agUgList.find(x => String(x.ag_ug || '').toUpperCase() === 'UG') || {
      is_available: isAvailable && Boolean(act?.ag_ug_breakdown?.some(x => x.is_available !== false)),
      fresh: { iso_count: isAvailable ? 0 : null, inchdia: isAvailable ? 0 : null },
      revision: { iso_count: isAvailable ? 0 : null, inchdia: isAvailable ? 0 : null },
      latest_revision_received: { iso_count: isAvailable ? 0 : null, inchdia: isAvailable ? 0 : null },
      void_deleted: { iso_count: isAvailable ? 0 : null, inchdia: isAvailable ? 0 : null },
      total_scope: { iso_count: isAvailable ? 0 : null, inchdia: isAvailable ? 0 : null }
    };

    const ag = agUgList.find(x => String(x.ag_ug || '').toUpperCase() === 'AG') || {
      is_available: isAvailable && Boolean(act?.ag_ug_breakdown?.some(x => x.is_available !== false)),
      fresh: { iso_count: isAvailable ? 0 : null, inchdia: isAvailable ? 0 : null },
      revision: { iso_count: isAvailable ? 0 : null, inchdia: isAvailable ? 0 : null },
      latest_revision_received: { iso_count: isAvailable ? 0 : null, inchdia: isAvailable ? 0 : null },
      void_deleted: { iso_count: isAvailable ? 0 : null, inchdia: isAvailable ? 0 : null },
      total_scope: { iso_count: isAvailable ? 0 : null, inchdia: isAvailable ? 0 : null }
    };

    return { ug, ag, raw: act, is_available: isAvailable };
  };

  const relData = getActivityData('rel');
  const fmrData = getActivityData('fmr', ['field_markup']);
  const spoolgenData = getActivityData('spoolgen_status', ['spoolgen', 'autospool', 'spooling']);
  const checkingData = getActivityData('checking_status', ['checking']);
  const ealpsData = getActivityData('ealps_status', ['ealps']);
  const issuedData = getActivityData('issued_status', ['issued']);

  const activityList = [
    { key: 'rel', titleLine1: 'ENGG. RELEASED', titleLine2: 'ISO', data: relData },
    { key: 'fmr', titleLine1: 'FIELD MARKUP', titleLine2: 'RECEIVED FROM SITE', data: fmrData },
    { key: 'spoolgen', titleLine1: 'SPOOLING ISO', titleLine2: 'COMPLETED', data: spoolgenData },
    { key: 'checking', titleLine1: 'SPOOLGEN ISO', titleLine2: 'CHECKING', data: checkingData },
    { key: 'ealps', titleLine1: 'eALPS', titleLine2: 'UPLOADING', data: ealpsData },
    { key: 'issued', titleLine1: 'SPOOLGEN ISO RELEASE TO SITE ', data: issuedData }
  ];

  // Calculate Activity % w.r.t Total Scope (for table header % w.r.t Scope)
  const calcProgressPct = (actInchDia, isAvailable = true) => {
    if (!isAvailable || actInchDia === null || actInchDia === undefined) return '-';
    if (!displayTotalScope || Number(displayTotalScope) <= 0) return '-';
    const rawPct = (Number(actInchDia || 0) / Number(displayTotalScope)) * 100.0;
    const finalPct = Math.min(rawPct, 100.0);
    return formatPercentage(finalPct, { decimals: 1 });
  };

  // Authoritative InchDia Progress % for Row 8 (UG + AG Activity wise Progress % Completed)
  const getInchdiaProgress = (act) => {
    if (!act.data.is_available) return '-';
    const backendVal = act.data.raw?.inchdia_progress_percent ??
      act.data.raw?.display_progress_percentage ??
      act.data.raw?.progress_percent ??
      act.data.raw?.progress?.inchdia_progress_percent ??
      act.data.raw?.progress?.display_progress_percentage ??
      act.data.raw?.progress?.percentage;

    if (backendVal !== undefined && backendVal !== null) {
      const num = Number(backendVal);
      if (!isNaN(num)) {
        return formatPercentage(Math.min(num, 100.0), { decimals: 1 });
      }
    }

    if (!displayTotalScope || Number(displayTotalScope) <= 0) return '-';
    const actLatestInchDia = (act.data.ug.fresh?.inchdia || 0) +
      (act.data.ug.revision?.inchdia || 0) +
      (act.data.ag.fresh?.inchdia || 0) +
      (act.data.ag.revision?.inchdia || 0);
    const rawPct = (Number(actLatestInchDia) / Number(displayTotalScope)) * 100.0;
    return formatPercentage(Math.min(rawPct, 100.0), { decimals: 1 });
  };

  // Authoritative ISO Sheet Progress % for Row 8 (UG + AG Activity wise Progress % Completed)
  const getIsoProgress = (act) => {
    if (!act.data.is_available) return '-';
    const backendVal = act.data.raw?.iso_progress_percent ??
      act.data.raw?.display_iso_progress_percentage ??
      act.data.raw?.iso_progress_pct ??
      act.data.raw?.progress?.iso_progress_percent ??
      act.data.raw?.progress?.display_iso_progress_percentage ??
      act.data.raw?.progress?.iso_percentage;

    if (backendVal !== undefined && backendVal !== null) {
      const num = Number(backendVal);
      if (!isNaN(num)) {
        return formatPercentage(Math.min(num, 100.0), { decimals: 1 });
      }
    }

    const resolvedIsoScope = totalScope?.effective_total_iso_scope ??
      totalScope?.total_iso_scope ??
      totalScope?.excel_total_iso_scope;

    if (resolvedIsoScope === undefined || resolvedIsoScope === null || Number(resolvedIsoScope) <= 0) {
      return 'N/A';
    }

    const actLatestIso = (act.data.ug.fresh?.iso_count || 0) +
      (act.data.ug.revision?.iso_count || 0) +
      (act.data.ag.fresh?.iso_count || 0) +
      (act.data.ag.revision?.iso_count || 0);
    const rawPct = (Number(actLatestIso) / Number(resolvedIsoScope)) * 100.0;
    return formatPercentage(Math.min(rawPct, 100.0), { decimals: 1 });
  };

  // Styling tokens - Subtle Excel-Style Borders & Theme-Aware Section Colors (Light & Dark Mode)
  const colors = {
    cardBg: isDark ? '#0B192C' : '#FFFFFF',
    borderColor: isDark ? 'rgba(148, 163, 184, 0.24)' : '#CBD5E1',
    headerNavyBg: isDark ? '#071B30' : '#1F4E79',
    navyBorder: isDark ? 'rgba(56, 189, 248, 0.28)' : '#4A6F94',
    navyBorderRight: isDark ? '1px solid rgba(56, 189, 248, 0.28)' : '1px solid #4A6F94',
    headerCyanBg: isDark ? '#12304D' : '#BDD7EE',
    headerCyanText: isDark ? '#BAE6FD' : '#0F2744',
    headerCyanBorder: isDark ? 'rgba(56, 189, 248, 0.32)' : '#94A3B8',
    progBandBg: isDark ? '#071B30' : '#1F4E79',
    progBandHighlight: '#FFFFFF',
    subHeaderBg: isDark ? '#0E243C' : '#DDEBF7',
    subHeaderText: isDark ? '#E2E8F0' : '#000000',
    subHeaderBorderBottom: isDark ? 'rgba(56, 189, 248, 0.45)' : '#94A3B8',
    whiteRowBg: isDark ? '#0F2138' : '#FFFFFF',
    textPrimary: isDark ? '#E2E8F0' : '#000000',
    textSecondary: isDark ? '#94A3B8' : '#000000',
    ugAgLabelBg: isDark ? '#0D1E33' : '#FFFFFF',
    ugAgLabelText: isDark ? '#F1F5F9' : '#000000',
    totalGreenRowBg: isDark ? '#0F2E28' : '#E2EFDA',
    totalGreenText: isDark ? '#6EE7B7' : '#000000',
    totalGreenBorder: isDark ? 'rgba(16, 185, 129, 0.35)' : '#A7D397',
    scopeRowBg: isDark ? '#102B46' : '#DDEBF7',
    scopeRowText: isDark ? '#7DD3FC' : '#000000',
    scopeRowBorder: isDark ? 'rgba(56, 189, 248, 0.35)' : '#94A3B8',
    progRowBg: isDark ? '#2B2412' : '#FFFFCC',
    progRowText: isDark ? '#FDE68A' : '#000000',
    progRowBorder: isDark ? 'rgba(251, 191, 36, 0.35)' : '#D4B85A',
    voidRowBg: isDark ? '#12263F' : '#DDEBF7',
    voidRowText: isDark ? '#BAE6FD' : '#000000',
    voidRowBorder: isDark ? 'rgba(56, 189, 248, 0.3)' : '#94A3B8',
    finalRowBg: isDark ? '#3B2507' : '#FFC000',
    finalRowText: isDark ? '#FEF3C7' : '#000000',
    finalRowBorder: isDark ? 'rgba(245, 158, 11, 0.45)' : '#D97706',
    dividerNavy: isDark ? '#1E3A5F' : '#94A3B8',
    holdLabelBg: isDark ? '#12304D' : '#BDD7EE',
    holdLabelText: isDark ? '#BAE6FD' : '#000000',
    holdBorder: isDark ? 'rgba(56, 189, 248, 0.32)' : '#94A3B8',
    fmpLabelBg: isDark ? '#12304D' : '#BDD7EE',
    fmpLabelText: isDark ? '#BAE6FD' : '#000000',
    fmpBorder: isDark ? 'rgba(56, 189, 248, 0.32)' : '#94A3B8'
  };

  const cellBorder = `1px solid ${colors.borderColor}`;
  const groupBorderRight = isDark ? '1px solid rgba(56, 189, 248, 0.32)' : '1px solid #94A3B8';
  const metaBorderRight = isDark ? '1px solid rgba(56, 189, 248, 0.32)' : '1px solid #94A3B8';

  return (
    <div className="dpr-report-container" ref={dprContainerRef} style={{ width: '100%', maxWidth: '100%', marginBottom: '32px', overflowX: 'hidden', boxSizing: 'border-box' }}>
      <style>{`
        .dpr-report-container .dpr-table-viewport {
          width: 100%;
          max-width: 100%;
          overflow-x: hidden;
          box-sizing: border-box;
        }
        .dpr-report-container .dpr-table-viewport .dpr-engineering-table {
          width: 100% !important;
          min-width: 0 !important;
          max-width: 100% !important;
          table-layout: fixed !important;
        }
        .dpr-report-container .dpr-table-viewport .dpr-engineering-table th,
        .dpr-report-container .dpr-table-viewport .dpr-engineering-table td {
          padding: 4px 3px !important;
          font-size: clamp(8.5px, 0.72vw, 11.5px) !important;
          line-height: 1.22 !important;
          word-break: normal !important;
          overflow-wrap: break-word !important;
          box-sizing: border-box !important;
        }
        .dpr-report-container .dpr-table-viewport .dpr-engineering-table td[rowspan],
        .dpr-report-container .dpr-table-viewport .dpr-engineering-table th[rowspan] {
          font-size: clamp(9px, 0.76vw, 12px) !important;
        }
        .dpr-report-container .dpr-table-viewport .dpr-engineering-table thead tr.header-title-row th {
          font-size: clamp(10.5px, 0.88vw, 13.5px) !important;
          padding: 6px 8px !important;
        }
      `}</style>
      {/* ==================== DPR REPORT HEADER BAR ==================== */}
      <div style={{
        background: colors.cardBg,
        border: `1px solid ${colors.borderColor}`,
        borderRadius: '14px 14px 0 0',
        padding: '14px 20px',
        borderBottom: `2px solid ${colors.headerNavyBg}`,
        boxShadow: isDark ? '0 4px 12px rgba(0, 0, 0, 0.4)' : '0 2px 6px rgba(0, 0, 0, 0.05)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '14px' }}>
          {/* Title & Date */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{
              background: colors.headerNavyBg,
              borderRadius: '8px',
              padding: '7px 10px',
              color: '#FFFFFF',
              display: 'flex',
              alignItems: 'center',
              boxShadow: '0 2px 6px rgba(15, 39, 68, 0.25)'
            }}>
              <Table2 size={18} strokeWidth={2.5} />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 800, color: colors.textPrimary, letterSpacing: '0.3px' }}>
                  SPOOLING PROGRESS - {projectName || 'PROJECT'}
                </h2>
                <span style={{
                  background: colors.headerNavyBg,
                  color: '#FFFFFF',
                  fontSize: '11px',
                  fontWeight: 800,
                  padding: '2px 8px',
                  borderRadius: '4px',
                  letterSpacing: '0.5px'
                }}>
                  DPR
                </span>
              </div>
              <div style={{ fontSize: '12px', color: colors.textSecondary, fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px' }}>
                <Calendar size={13} />
                <span>Report Date: <strong style={{ color: colors.textPrimary }}>{isDateFiltered ? dateFilterLabel : getCurrentFormattedDate()}</strong></span>
              </div>
            </div>
          </div>

          {/* Scope Pills & Edit Scope */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap' }}>
            {/* Multi-Select DPR Date Filter Dropdown */}
            <div ref={dropdownRef} style={{ position: 'relative' }}>
              <div
                onClick={() => setIsDropdownOpen(prev => !prev)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  background: isDark ? 'rgba(30, 41, 59, 0.95)' : '#F8FAFC',
                  padding: '5px 12px',
                  borderRadius: '9px',
                  border: isDropdownOpen
                    ? `1.5px solid ${isDark ? '#38BDF8' : '#0284C7'}`
                    : `1.5px solid ${isDark ? '#475569' : '#CBD5E1'}`,
                  boxShadow: isDropdownOpen
                    ? (isDark ? '0 0 0 3px rgba(56, 189, 248, 0.2)' : '0 0 0 3px rgba(2, 132, 199, 0.15)')
                    : (isDark ? '0 1px 3px rgba(0, 0, 0, 0.3)' : '0 1px 2px rgba(0, 0, 0, 0.05)'),
                  cursor: 'pointer',
                  transition: 'all 0.18s ease',
                  userSelect: 'none',
                  minHeight: '34px',
                  boxSizing: 'border-box'
                }}
                title="Click to filter DPR by dates"
              >
                {/* Calendar Icon on the left side */}
                <Calendar size={14} style={{ color: isDark ? '#38BDF8' : '#0284C7', flexShrink: 0 }} />

                {/* Static Label: Always "DPR Filter" */}
                <span style={{
                  fontSize: '12.5px',
                  fontWeight: 700,
                  color: isDark ? '#F1F5F9' : '#0F172A',
                  whiteSpace: 'nowrap'
                }}>
                  DPR Filter
                </span>

                {/* Dropdown chevron on the right side */}
                <ChevronDown
                  size={14}
                  style={{
                    color: isDark ? '#94A3B8' : '#64748B',
                    transform: isDropdownOpen ? 'rotate(180deg)' : 'none',
                    transition: 'transform 0.2s ease',
                    flexShrink: 0,
                    marginLeft: '2px'
                  }}
                />
              </div>

              {/* Dropdown Menu */}
              {isDropdownOpen && (
                <div
                  className="ui-dropdown-enter"
                  style={{
                    position: 'absolute',
                    top: 'calc(100% + 6px)',
                    left: 0,
                    width: '300px',
                    background: isDark ? '#0F172A' : '#FFFFFF',
                    border: `1px solid ${isDark ? '#334155' : '#CBD5E1'}`,
                    borderRadius: '12px',
                    boxShadow: isDark
                      ? '0 10px 25px -5px rgba(0, 0, 0, 0.6), 0 8px 10px -6px rgba(0, 0, 0, 0.5)'
                      : '0 10px 25px -5px rgba(0, 0, 0, 0.15), 0 8px 10px -6px rgba(0, 0, 0, 0.1)',
                    zIndex: 1100,
                    padding: '10px',
                    boxSizing: 'border-box'
                  }}
                >
                  {/* Search Input Field */}
                  <div style={{ position: 'relative', marginBottom: '8px' }}>
                    <Search
                      size={13}
                      style={{
                        position: 'absolute',
                        left: '10px',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        color: isDark ? '#64748B' : '#94A3B8'
                      }}
                    />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search date..."
                      style={{
                        width: '100%',
                        background: isDark ? '#1E293B' : '#F1F5F9',
                        border: `1px solid ${isDark ? '#334155' : '#E2E8F0'}`,
                        borderRadius: '7px',
                        padding: '6px 10px 6px 30px',
                        fontSize: '12px',
                        fontWeight: 600,
                        color: isDark ? '#F1F5F9' : '#0F172A',
                        boxSizing: 'border-box',
                        outline: 'none'
                      }}
                      autoFocus
                    />
                  </div>

                  {/* Header: Select All / Clear All */}
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '5px 8px',
                    marginBottom: '6px',
                    background: isDark ? '#1E293B' : '#F8FAFC',
                    borderRadius: '7px',
                    border: `1px solid ${isDark ? '#334155' : '#E2E8F0'}`
                  }}>
                    <button
                      type="button"
                      onClick={handleSelectAll}
                      style={{
                        fontSize: '11.5px',
                        fontWeight: 700,
                        color: isDark ? '#38BDF8' : '#0284C7',
                        background: 'none',
                        border: 'none',
                        cursor: 'pointer',
                        padding: 0
                      }}
                    >
                      Select All ({allDates.length})
                    </button>
                    <button
                      type="button"
                      onClick={handleClearAll}
                      style={{
                        fontSize: '11.5px',
                        fontWeight: 600,
                        color: isDark ? '#94A3B8' : '#64748B',
                        background: 'none',
                        border: 'none',
                        cursor: 'pointer',
                        padding: 0
                      }}
                    >
                      Clear All
                    </button>
                  </div>

                  {/* Scrollable Date Options List */}
                  <div style={{
                    maxHeight: '210px',
                    overflowY: 'auto',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '2px',
                    paddingRight: '2px'
                  }}>
                    {filteredDates.length === 0 ? (
                      <div style={{
                        padding: '16px 10px',
                        fontSize: '12px',
                        color: colors.textSecondary,
                        textAlign: 'center'
                      }}>
                        No matching dates found
                      </div>
                    ) : (
                      filteredDates.map((dateStr) => {
                        const checked = isSelected(dateStr);
                        return (
                          <div
                            key={dateStr}
                            onClick={() => toggleDate(dateStr)}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '8px',
                              padding: '6px 8px',
                              borderRadius: '6px',
                              cursor: 'pointer',
                              background: checked
                                ? (isDark ? 'rgba(56, 189, 248, 0.15)' : 'rgba(2, 136, 209, 0.1)')
                                : 'transparent',
                              transition: 'background-color 0.12s ease',
                              userSelect: 'none'
                            }}
                            onMouseEnter={(e) => {
                              if (!checked) e.currentTarget.style.background = isDark ? '#1E293B' : '#F1F5F9';
                            }}
                            onMouseLeave={(e) => {
                              if (!checked) e.currentTarget.style.background = 'transparent';
                            }}
                          >
                            {checked ? (
                              <CheckSquare
                                size={15}
                                style={{
                                  color: isDark ? '#38BDF8' : '#0284C7',
                                  flexShrink: 0
                                }}
                              />
                            ) : (
                              <Square
                                size={15}
                                style={{
                                  color: isDark ? '#64748B' : '#94A3B8',
                                  flexShrink: 0
                                }}
                              />
                            )}
                            <span style={{
                              fontSize: '12.5px',
                              fontWeight: checked ? 800 : 500,
                              color: checked
                                ? (isDark ? '#38BDF8' : '#0284C7')
                                : (isDark ? '#E2E8F0' : '#1E293B')
                            }}>
                              {formatToDDMMMYYYY(dateStr)}
                            </span>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* Summary Footer */}
                  <div style={{
                    marginTop: '6px',
                    paddingTop: '6px',
                    borderTop: `1px solid ${isDark ? '#334155' : '#E2E8F0'}`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    fontSize: '11px',
                    color: colors.textSecondary
                  }}>
                    <span>
                      {selectedDates.length === 0
                        ? 'All dates active'
                        : `${selectedDates.length} of ${allDates.length} selected`}
                    </span>
                    <button
                      type="button"
                      onClick={() => setIsDropdownOpen(false)}
                      style={{
                        background: colors.headerNavyBg,
                        color: '#FFFFFF',
                        border: 'none',
                        borderRadius: '5px',
                        padding: '3px 9px',
                        fontSize: '11px',
                        fontWeight: 700,
                        cursor: 'pointer'
                      }}
                    >
                      Done
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div style={{ fontSize: '12.5px', color: colors.textSecondary, fontWeight: 600 }}>
              AG Scope: <strong style={{ color: isDark ? '#60A5FA' : '#1D4ED8', fontWeight: 800 }}>{displayAgScope !== null && displayAgScope !== undefined ? formatIndianNumber(displayAgScope) : '-'}</strong>
            </div>
            <div style={{ fontSize: '12.5px', color: colors.textSecondary, fontWeight: 600 }}>
              UG Scope: <strong style={{ color: isDark ? '#34D399' : '#047857', fontWeight: 800 }}>{displayUgScope !== null && displayUgScope !== undefined ? formatIndianNumber(displayUgScope) : '-'}</strong>
            </div>
            <div style={{ fontSize: '12.5px', color: colors.textSecondary, fontWeight: 600 }}>
              Overall Scope: <strong style={{ color: '#D97706', fontSize: '13.5px', fontWeight: 800 }}>{displayTotalScope !== null && displayTotalScope !== undefined ? formatIndianNumber(displayTotalScope) : '-'}</strong>
            </div>

            {isAdmin && (
              <button
                type="button"
                onClick={handleOpenEditModal}
                style={{
                  background: colors.headerNavyBg,
                  color: '#FFFFFF',
                  border: isDark ? '1px solid #475569' : 'none',
                  borderRadius: '6px',
                  padding: '6px 12px',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  boxShadow: '0 2px 4px rgba(0, 0, 0, 0.15)',
                  transition: 'all 0.2s ease'
                }}
                onMouseEnter={(e) => { e.currentTarget.style.opacity = '0.9'; }}
                onMouseLeave={(e) => { e.currentTarget.style.opacity = '1'; }}
              >
                <Edit2 size={13} />
                <span>Edit Scope</span>
              </button>
            )}

            {/* Export PDF Button */}
            <button
              type="button"
              onClick={handleExportPdf}
              disabled={isExportingPdf}
              title="Export Complete DPR to PDF"
              style={{
                background: isDark ? 'rgba(30, 41, 59, 0.8)' : '#F1F5F9',
                color: isDark ? '#38BDF8' : '#0284C7',
                border: isDark ? '1px solid #334155' : '1px solid #CBD5E1',
                borderRadius: '6px',
                padding: '6px 12px',
                fontSize: '12px',
                fontWeight: 700,
                cursor: isExportingPdf ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                boxShadow: '0 1px 3px rgba(0, 0, 0, 0.08)',
                transition: 'all 0.18s ease'
              }}
            >
              {isExportingPdf ? <Loader2 size={13} className="spin" /> : <Download size={13} />}
              <span>{isExportingPdf ? 'Exporting...' : 'Export PDF'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* ==================== MAIN EXCEL-STYLE ENGINEERING REPORT TABLE ==================== */}
      <div
        className="dpr-table-viewport"
        style={{
          width: '100%',
          maxWidth: '100%',
          overflowX: 'hidden',
          background: colors.cardBg,
          border: `1px solid ${colors.borderColor}`,
          borderTop: 'none',
          borderRadius: '0 0 14px 14px',
          boxShadow: isDark ? '0 8px 24px rgba(0, 0, 0, 0.45)' : '0 4px 14px rgba(0, 0, 0, 0.06)',
          boxSizing: 'border-box'
        }}
      >
        <table
          ref={dprTableRef}
          className="dpr-engineering-table"
          style={{
            width: '100%',
            tableLayout: 'fixed',
            backgroundColor: colors.cardBg,
            border: cellBorder,
            borderCollapse: 'collapse',
            fontSize: '11px',
            fontFamily: "'Poppins', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
            textAlign: 'center',
            lineHeight: 1.3
          }}
        >
          <colgroup>
            <col style={{ width: '8%' }} />
            <col style={{ width: '4.8%' }} />
            <col style={{ width: '7.2%' }} />
            <col style={{ width: '6.5%' }} />
            {activityList.map((act) => (
              <React.Fragment key={act.key + '_cols'}>
                <col style={{ width: '5.5%' }} />
                <col style={{ width: '5.75%' }} />
              </React.Fragment>
            ))}
            <col style={{ width: '6%' }} />
          </colgroup>
          {/* ==================== THEAD: 4 EXCEL-STYLE HEADER ROWS ==================== */}
          <thead>
            {/* ROW 1: FULL-WIDTH DARK NAVY TITLE ROW */}
            <tr className="header-title-row" style={{ background: colors.headerNavyBg, backgroundColor: colors.headerNavyBg, color: '#FFFFFF' }}>
              <th
                colSpan={17}
                style={{
                  padding: '6px 8px',
                  border: `1px solid ${colors.navyBorder}`,
                  borderBottom: `1px solid ${colors.navyBorder}`,
                  background: colors.headerNavyBg,
                  backgroundColor: colors.headerNavyBg,
                  color: '#FFFFFF',
                  fontSize: '13.5px',
                  fontWeight: 700,
                  letterSpacing: '0.4px',
                  textDecoration: 'underline',
                  textUnderlineOffset: '3px',
                  verticalAlign: 'middle',
                  textAlign: 'center',
                  boxSizing: 'border-box',
                  overflow: 'visible'
                }}
              >
                DPR STATUS - {projectName || 'PROJECT'}
              </th>
            </tr>

            {/* ROW 2: PROJECT BANNER + 6 LIGHT-BLUE ACTIVITY HEADERS + REPORT DATE */}
            <tr className="header-primary-row" style={{ background: colors.headerCyanBg, backgroundColor: colors.headerCyanBg, color: colors.textPrimary }}>
              <th
                colSpan={4}
                className="header-project-banner"
                style={{
                  padding: '6px 6px',
                  border: cellBorder,
                  borderRight: groupBorderRight,
                  borderBottom: `1px solid ${colors.headerCyanBorder}`,
                  background: colors.headerCyanBg,
                  backgroundColor: colors.headerCyanBg,
                  color: colors.headerCyanText,
                  fontSize: '12px',
                  fontWeight: 700,
                  verticalAlign: 'middle',
                  textAlign: 'center',
                  boxSizing: 'border-box',
                  overflow: 'visible'
                }}
              >
                {projectName || 'PROJECT'}
              </th>

              {/* 6 Activity Major Headings (Light Blue background, Dark text, Bold, Centered) */}
              {activityList.map((act) => (
                <th
                  key={act.key}
                  colSpan={2}
                  className="activity-main-header"
                  style={{
                    padding: '6px 4px',
                    border: cellBorder,
                    borderRight: groupBorderRight,
                    borderBottom: `1px solid ${colors.headerCyanBorder}`,
                    background: colors.headerCyanBg,
                    backgroundColor: colors.headerCyanBg,
                    color: colors.headerCyanText,
                    fontSize: '11.5px',
                    fontWeight: 700,
                    verticalAlign: 'middle',
                    textAlign: 'center',
                    lineHeight: '1.25',
                    boxSizing: 'border-box',
                    overflow: 'visible'
                  }}
                >
                  <div>{act.titleLine1}</div>
                  {act.titleLine2 && <div style={{ fontSize: '10.5px', fontWeight: 700 }}>{act.titleLine2}</div>}
                </th>
              ))}

              {/* Report Date Cell above Remarks */}
              <th
                style={{
                  padding: '6px 4px',
                  border: cellBorder,
                  borderBottom: `1px solid ${colors.headerCyanBorder}`,
                  fontSize: '11px',
                  fontWeight: 700,
                  background: colors.headerCyanBg,
                  backgroundColor: colors.headerCyanBg,
                  color: colors.headerCyanText,
                  verticalAlign: 'middle',
                  textAlign: 'center',
                  boxSizing: 'border-box',
                  overflow: 'visible'
                }}
              >
                {isDateFiltered ? dateFilterLabel : getCurrentFormattedDate()}
              </th>
            </tr>

            {/* ROW 3: PROGRESS ROW (% w.r.t Scope + Activity Percentages) */}
            <tr className="header-prog-row" style={{ background: colors.progBandBg, backgroundColor: colors.progBandBg, color: '#FFFFFF' }}>
              <th
                colSpan={4}
                className="header-prog-label"
                style={{
                  padding: '4px 6px',
                  border: `1px solid ${colors.navyBorder}`,
                  borderRight: groupBorderRight,
                  borderBottom: `1px solid ${colors.navyBorder}`,
                  background: colors.progBandBg,
                  backgroundColor: colors.progBandBg,
                  color: '#FFFFFF',
                  fontSize: '11.5px',
                  fontWeight: 700,
                  verticalAlign: 'middle',
                  textAlign: 'center',
                  boxSizing: 'border-box',
                  overflow: 'visible'
                }}
              >
                % w.r.t. Scope
              </th>
              {activityList.map((act) => {
                const actLatestInchDia = (act.data.ug.fresh?.inchdia || 0) +
                  (act.data.ug.revision?.inchdia || 0) +
                  (act.data.ag.fresh?.inchdia || 0) +
                  (act.data.ag.revision?.inchdia || 0);

                const pctStr = calcProgressPct(actLatestInchDia, act.data.is_available);

                return (
                  <th
                    key={act.key + '_prog'}
                    colSpan={2}
                    style={{
                      padding: '4px 4px',
                      border: `1px solid ${colors.navyBorder}`,
                      borderRight: groupBorderRight,
                      borderBottom: `1px solid ${colors.navyBorder}`,
                      background: colors.progBandBg,
                      backgroundColor: colors.progBandBg,
                      color: isScopePersisted ? colors.progBandHighlight : '#CBD5E1',
                      fontSize: '11.5px',
                      fontWeight: 400,
                      verticalAlign: 'middle',
                      textAlign: 'center',
                      boxSizing: 'border-box',
                      overflow: 'visible'
                    }}
                  >
                    {pctStr}
                  </th>
                );
              })}
              <th
                style={{
                  padding: '4px 4px',
                  border: `1px solid ${colors.navyBorder}`,
                  borderBottom: `1px solid ${colors.navyBorder}`,
                  background: colors.progBandBg,
                  backgroundColor: colors.progBandBg,
                  color: '#FFFFFF',
                  verticalAlign: 'middle',
                  textAlign: 'center',
                  boxSizing: 'border-box',
                  overflow: 'visible'
                }}
              />
            </tr>

            {/* ROW 4: SUB-COLUMN HEADERS (Project, AG / UG, Overall Scope ID, Fresh / Revision, No. of ISO Sheet, InchDia, Remarks) */}
            <tr className="header-subcols-row" style={{ background: colors.subHeaderBg, backgroundColor: colors.subHeaderBg, color: colors.subHeaderText }}>
              <th style={{
                padding: '5px 4px',
                border: cellBorder,
                borderBottom: `1px solid ${colors.subHeaderBorderBottom}`,
                background: colors.subHeaderBg,
                backgroundColor: colors.subHeaderBg,
                color: colors.subHeaderText,
                fontSize: '11px',
                fontWeight: 700,
                verticalAlign: 'middle',
                textAlign: 'center',
                boxSizing: 'border-box',
                overflow: 'visible'
              }}>
                Project
              </th>
              <th style={{
                padding: '5px 4px',
                border: cellBorder,
                borderBottom: `1px solid ${colors.subHeaderBorderBottom}`,
                background: colors.subHeaderBg,
                backgroundColor: colors.subHeaderBg,
                color: colors.subHeaderText,
                fontSize: '11px',
                fontWeight: 700,
                verticalAlign: 'middle',
                textAlign: 'center',
                boxSizing: 'border-box',
                overflow: 'visible'
              }}>
                AG / UG
              </th>
              <th style={{
                padding: '5px 4px',
                border: cellBorder,
                borderBottom: `1px solid ${colors.subHeaderBorderBottom}`,
                background: colors.subHeaderBg,
                backgroundColor: colors.subHeaderBg,
                color: colors.subHeaderText,
                fontSize: '11px',
                fontWeight: 700,
                verticalAlign: 'middle',
                textAlign: 'center',
                boxSizing: 'border-box',
                overflow: 'visible'
              }}>
                Overall Scope ID
              </th>
              <th style={{
                padding: '5px 4px',
                border: cellBorder,
                borderRight: metaBorderRight,
                borderBottom: `1px solid ${colors.subHeaderBorderBottom}`,
                background: colors.subHeaderBg,
                backgroundColor: colors.subHeaderBg,
                color: colors.subHeaderText,
                fontSize: '11px',
                fontWeight: 700,
                verticalAlign: 'middle',
                textAlign: 'center',
                boxSizing: 'border-box',
                overflow: 'visible'
              }}>
                Fresh / Revision
              </th>
              {activityList.map((act) => (
                <React.Fragment key={act.key + '_subcols'}>
                  <th style={{
                    padding: '5px 3px',
                    border: cellBorder,
                    borderRight: cellBorder,
                    borderBottom: `1px solid ${colors.subHeaderBorderBottom}`,
                    background: colors.subHeaderBg,
                    backgroundColor: colors.subHeaderBg,
                    color: colors.subHeaderText,
                    fontSize: '10.5px',
                    fontWeight: 700,
                    verticalAlign: 'middle',
                    textAlign: 'center',
                    boxSizing: 'border-box',
                    overflow: 'visible'
                  }}>
                    No. of ISO Sheet
                  </th>
                  <th style={{
                    padding: '5px 3px',
                    border: cellBorder,
                    borderRight: groupBorderRight,
                    borderBottom: `1px solid ${colors.subHeaderBorderBottom}`,
                    background: colors.subHeaderBg,
                    backgroundColor: colors.subHeaderBg,
                    color: colors.subHeaderText,
                    fontSize: '10.5px',
                    fontWeight: 700,
                    verticalAlign: 'middle',
                    textAlign: 'center',
                    boxSizing: 'border-box',
                    overflow: 'visible'
                  }}>
                    InchDia
                  </th>
                </React.Fragment>
              ))}
              <th style={{
                padding: '5px 4px',
                border: cellBorder,
                borderBottom: `1px solid ${colors.subHeaderBorderBottom}`,
                background: colors.subHeaderBg,
                backgroundColor: colors.subHeaderBg,
                color: colors.subHeaderText,
                fontSize: '11px',
                fontWeight: 700,
                verticalAlign: 'middle',
                textAlign: 'center',
                boxSizing: 'border-box',
                overflow: 'visible'
              }}>
                Remarks
              </th>
            </tr>
          </thead>

          {/* ==================== TBODY: ALL ROWS ==================== */}
          <tbody>
            {isDateFiltered && Number(totalScope?.total_records || 0) === 0 ? (
              <tr>
                <td
                  colSpan={17}
                  style={{
                    padding: '70px 24px',
                    textAlign: 'center',
                    background: colors.whiteRowBg,
                    border: cellBorder
                  }}
                >
                  <div style={{
                    width: '56px',
                    height: '56px',
                    borderRadius: '16px',
                    background: isDark ? 'rgba(56, 189, 248, 0.12)' : 'rgba(2, 136, 209, 0.1)',
                    color: isDark ? '#38BDF8' : '#0284C7',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    margin: '0 auto 16px'
                  }}>
                    <Calendar size={28} />
                  </div>
                  <h4 style={{ margin: '0 0 8px 0', fontSize: '18px', fontWeight: 800, color: colors.textPrimary }}>
                    No DPR Data Available For Selected Dates
                  </h4>
                  <p style={{ margin: '0 0 18px 0', fontSize: '13px', color: colors.textSecondary, maxWidth: '440px', marginInline: 'auto', lineHeight: '1.5' }}>
                    No DPR progress records found matching <strong>{dateFilterLabel}</strong> for project <strong>{projectName}</strong>.
                  </p>
                  <button
                    type="button"
                    onClick={() => onDatesChange && onDatesChange([])}
                    style={{
                      background: colors.headerNavyBg,
                      color: '#FFFFFF',
                      border: isDark ? '1px solid #475569' : 'none',
                      borderRadius: '8px',
                      padding: '8px 20px',
                      fontSize: '12.5px',
                      fontWeight: 700,
                      cursor: 'pointer',
                      boxShadow: '0 2px 6px rgba(0, 0, 0, 0.2)',
                      transition: 'all 0.2s ease'
                    }}
                    onMouseEnter={(e) => { e.currentTarget.style.opacity = '0.9'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.opacity = '1'; }}
                  >
                    View All Dates
                  </button>
                </td>
              </tr>
            ) : (
              <>
            {/* ---------------- 1. UG FRESH ---------------- */}
            <tr style={{ background: colors.whiteRowBg, height: '34px' }}>
              {/* Project Name (Spans all 6 rows: UG Fresh, UG Rev, UG Tot, AG Fresh, AG Rev, AG Tot) */}
              <td
                rowSpan={6}
                style={{
                  padding: '8px',
                  border: cellBorder,
                  borderRight: metaBorderRight,
                  fontWeight: 400,
                  fontSize: '14px',
                  color: colors.textPrimary,
                  background: colors.whiteRowBg,
                  backgroundColor: colors.whiteRowBg,
                  verticalAlign: 'middle',
                  textAlign: 'center',
                  letterSpacing: '0.3px'
                }}
              >
                {projectName || 'Project'}
              </td>

              {/* UG Label (Spans Fresh + Rev) */}
              <td
                rowSpan={2}
                style={{
                  padding: '6px',
                  border: cellBorder,
                  borderRight: cellBorder,
                  fontWeight: 400,
                  fontSize: '13px',
                  color: colors.ugAgLabelText,
                  background: colors.ugAgLabelBg,
                  verticalAlign: 'middle',
                  textAlign: 'center'
                }}
              >
                UG
              </td>

              {/* UG Overall Scope ID (Spans Fresh + Rev) */}
              <td
                rowSpan={2}
                style={{
                  padding: '6px',
                  border: cellBorder,
                  borderRight: cellBorder,
                  fontWeight: 400,
                  fontSize: '13.5px',
                  color: colors.textPrimary,
                  background: colors.whiteRowBg,
                  verticalAlign: 'middle',
                  textAlign: 'center'
                }}
              >
                {displayUgScope !== null && displayUgScope !== undefined ? formatDprCellNumber(displayUgScope) : '-'}
              </td>

              {/* Fresh */}
              <td style={{
                padding: '6px',
                border: cellBorder,
                borderRight: metaBorderRight,
                fontWeight: 400,
                color: colors.textPrimary,
                background: colors.whiteRowBg
              }}>
                Fresh
              </td>

              {/* 6 Activities Fresh */}
              {activityList.map((act) => (
                <React.Fragment key={act.key + '_ug_fresh'}>
                  <td style={{ padding: '6px', border: cellBorder, color: colors.textPrimary, fontWeight: 400 }}>
                    {formatDprCellNumber(act.data.ug.fresh?.iso_count)}
                  </td>
                  <td style={{ padding: '6px', border: cellBorder, borderRight: groupBorderRight, color: colors.textPrimary, fontWeight: 400 }}>
                    {formatDprCellNumber(act.data.ug.fresh?.inchdia)}
                  </td>
                </React.Fragment>
              ))}

              {/* Remarks */}
              <td style={{ padding: '6px', border: cellBorder, color: colors.textSecondary, fontWeight: 400 }}>-</td>
            </tr>

            {/* ---------------- 2. UG REVISION ---------------- */}
            <tr style={{ background: colors.whiteRowBg, height: '34px' }}>
              <td style={{
                padding: '6px',
                border: cellBorder,
                borderRight: metaBorderRight,
                fontWeight: 400,
                color: colors.textPrimary,
                background: colors.whiteRowBg
              }}>
                Revision
              </td>

              {activityList.map((act) => (
                <React.Fragment key={act.key + '_ug_rev'}>
                  <td style={{ padding: '6px', border: cellBorder, color: colors.textPrimary, fontWeight: 400 }}>
                    {formatDprCellNumber(act.data.ug.revision?.iso_count)}
                  </td>
                  <td style={{ padding: '6px', border: cellBorder, borderRight: groupBorderRight, color: colors.textPrimary, fontWeight: 400 }}>
                    {formatDprCellNumber(act.data.ug.revision?.inchdia)}
                  </td>
                </React.Fragment>
              ))}

              <td style={{ padding: '6px', border: cellBorder, color: colors.textSecondary, fontWeight: 400 }}>-</td>
            </tr>

            {/* ---------------- 3. UG-TOTAL ROW ---------------- */}
            <tr style={{
              background: colors.totalGreenRowBg,
              borderTop: `1px solid ${colors.totalGreenBorder}`,
              borderBottom: `1px solid ${colors.totalGreenBorder}`,
              height: '36px'
            }}>
              <td colSpan={2} style={{
                padding: '6px 10px',
                border: cellBorder,
                borderRight: cellBorder,
                fontWeight: 400,
                fontSize: '12.5px',
                color: colors.totalGreenText,
                textAlign: 'left'
              }}>
                UG-Total
              </td>

              <td style={{
                padding: '6px',
                border: cellBorder,
                borderRight: metaBorderRight,
                fontWeight: 400,
                color: colors.totalGreenText,
                fontSize: '12.5px'
              }}>
                Total
              </td>

              {activityList.map((act) => {
                const isActAvail = act.data.is_available;
                const ugTotIso = isActAvail ? (act.data.ug.fresh?.iso_count || 0) + (act.data.ug.revision?.iso_count || 0) : null;
                const ugTotInch = isActAvail ? (act.data.ug.fresh?.inchdia || 0) + (act.data.ug.revision?.inchdia || 0) : null;

                return (
                  <React.Fragment key={act.key + '_ug_tot'}>
                    <td style={{ padding: '6px', border: cellBorder, fontWeight: 400, color: colors.totalGreenText }}>
                      {formatDprCellNumber(ugTotIso)}
                    </td>
                    <td style={{ padding: '6px', border: cellBorder, borderRight: groupBorderRight, fontWeight: 400, color: colors.totalGreenText }}>
                      {formatDprCellNumber(ugTotInch)}
                    </td>
                  </React.Fragment>
                );
              })}

              <td style={{ padding: '6px', border: cellBorder, color: colors.totalGreenText, fontWeight: 400 }}>-</td>
            </tr>

            {/* ---------------- 4. AG FRESH ---------------- */}
            <tr style={{ background: colors.whiteRowBg, height: '34px' }}>
              <td
                rowSpan={2}
                style={{
                  padding: '6px',
                  border: cellBorder,
                  borderRight: cellBorder,
                  fontWeight: 400,
                  fontSize: '13px',
                  color: colors.ugAgLabelText,
                  background: colors.ugAgLabelBg,
                  verticalAlign: 'middle',
                  textAlign: 'center'
                }}
              >
                AG
              </td>

              <td
                rowSpan={2}
                style={{
                  padding: '6px',
                  border: cellBorder,
                  borderRight: cellBorder,
                  fontWeight: 400,
                  fontSize: '13.5px',
                  color: colors.textPrimary,
                  background: colors.whiteRowBg,
                  verticalAlign: 'middle',
                  textAlign: 'center'
                }}
              >
                {displayAgScope !== null && displayAgScope !== undefined ? formatDprCellNumber(displayAgScope) : '-'}
              </td>

              <td style={{
                padding: '6px',
                border: cellBorder,
                borderRight: metaBorderRight,
                fontWeight: 400,
                color: colors.textPrimary,
                background: colors.whiteRowBg
              }}>
                Fresh
              </td>

              {activityList.map((act) => (
                <React.Fragment key={act.key + '_ag_fresh'}>
                  <td style={{ padding: '6px', border: cellBorder, color: colors.textPrimary, fontWeight: 400 }}>
                    {formatDprCellNumber(act.data.ag.fresh?.iso_count)}
                  </td>
                  <td style={{ padding: '6px', border: cellBorder, borderRight: groupBorderRight, color: colors.textPrimary, fontWeight: 400 }}>
                    {formatDprCellNumber(act.data.ag.fresh?.inchdia)}
                  </td>
                </React.Fragment>
              ))}

              <td style={{ padding: '6px', border: cellBorder, color: colors.textSecondary, fontWeight: 400 }}>-</td>
            </tr>

            {/* ---------------- 5. AG REVISION ---------------- */}
            <tr style={{ background: colors.whiteRowBg, height: '34px' }}>
              <td style={{
                padding: '6px',
                border: cellBorder,
                borderRight: metaBorderRight,
                fontWeight: 400,
                color: colors.textPrimary,
                background: colors.whiteRowBg
              }}>
                Revision
              </td>

              {activityList.map((act) => (
                <React.Fragment key={act.key + '_ag_rev'}>
                  <td style={{ padding: '6px', border: cellBorder, color: colors.textPrimary, fontWeight: 400 }}>
                    {formatDprCellNumber(act.data.ag.revision?.iso_count)}
                  </td>
                  <td style={{ padding: '6px', border: cellBorder, borderRight: groupBorderRight, color: colors.textPrimary, fontWeight: 400 }}>
                    {formatDprCellNumber(act.data.ag.revision?.inchdia)}
                  </td>
                </React.Fragment>
              ))}

              <td style={{ padding: '6px', border: cellBorder, color: colors.textSecondary, fontWeight: 400 }}>-</td>
            </tr>

            {/* ---------------- 6. AG-TOTAL ROW ---------------- */}
            <tr style={{
              background: colors.totalGreenRowBg,
              borderTop: `1px solid ${colors.totalGreenBorder}`,
              borderBottom: `1px solid ${colors.totalGreenBorder}`,
              height: '36px'
            }}>
              <td colSpan={2} style={{
                padding: '6px 10px',
                border: cellBorder,
                borderRight: cellBorder,
                fontWeight: 400,
                fontSize: '12.5px',
                color: colors.totalGreenText,
                textAlign: 'left'
              }}>
                AG-Total
              </td>

              <td style={{
                padding: '6px',
                border: cellBorder,
                borderRight: metaBorderRight,
                fontWeight: 400,
                color: colors.totalGreenText,
                fontSize: '12.5px'
              }}>
                Total
              </td>

              {activityList.map((act) => {
                const isActAvail = act.data.is_available;
                const agTotIso = isActAvail ? (act.data.ag.fresh?.iso_count || 0) + (act.data.ag.revision?.iso_count || 0) : null;
                const agTotInch = isActAvail ? (act.data.ag.fresh?.inchdia || 0) + (act.data.ag.revision?.inchdia || 0) : null;

                return (
                  <React.Fragment key={act.key + '_ag_tot'}>
                    <td style={{ padding: '6px', border: cellBorder, fontWeight: 400, color: colors.totalGreenText }}>
                      {formatDprCellNumber(agTotIso)}
                    </td>
                    <td style={{ padding: '6px', border: cellBorder, borderRight: groupBorderRight, fontWeight: 400, color: colors.totalGreenText }}>
                      {formatDprCellNumber(agTotInch)}
                    </td>
                  </React.Fragment>
                );
              })}

              <td style={{ padding: '6px', border: cellBorder, color: colors.totalGreenText, fontWeight: 400 }}>-</td>
            </tr>

            {/* ---------------- 7. TOTAL SCOPE (UG + AG) ---------------- */}
            <tr style={{
              background: colors.scopeRowBg,
              borderTop: `1px solid ${colors.scopeRowBorder}`,
              borderBottom: `1px solid ${colors.scopeRowBorder}`,
              height: '38px'
            }}>
              <td colSpan={2} style={{
                padding: '8px 10px',
                border: cellBorder,
                borderRight: cellBorder,
                fontWeight: 400,
                fontSize: '13px',
                color: colors.scopeRowText,
                textAlign: 'left'
              }}>
                Total Scope (UG + AG)
              </td>

              <td style={{
                padding: '8px',
                border: cellBorder,
                borderRight: cellBorder,
                fontWeight: 400,
                fontSize: '13.5px',
                color: colors.scopeRowText
              }}>
                {displayTotalScope !== null && displayTotalScope !== undefined ? formatDprCellNumber(displayTotalScope) : '-'}
              </td>

              <td style={{
                padding: '8px',
                border: cellBorder,
                borderRight: metaBorderRight,
                fontWeight: 400,
                fontSize: '13px',
                color: colors.scopeRowText
              }}>
                Total Scope
              </td>

              {activityList.map((act) => {
                const isActAvail = act.data.is_available;
                const totScopeIso = isActAvail ? (act.data.ug.fresh?.iso_count || 0) +
                  (act.data.ug.revision?.iso_count || 0) +
                  (act.data.ag.fresh?.iso_count || 0) +
                  (act.data.ag.revision?.iso_count || 0) : null;

                const totScopeInch = isActAvail ? (act.data.ug.fresh?.inchdia || 0) +
                  (act.data.ug.revision?.inchdia || 0) +
                  (act.data.ag.fresh?.inchdia || 0) +
                  (act.data.ag.revision?.inchdia || 0) : null;

                return (
                  <React.Fragment key={act.key + '_tot_scope'}>
                    <td style={{ padding: '8px 6px', border: cellBorder, fontWeight: 400, color: colors.scopeRowText, fontSize: '13px' }}>
                      {formatDprCellNumber(totScopeIso)}
                    </td>
                    <td style={{ padding: '8px 6px', border: cellBorder, borderRight: groupBorderRight, fontWeight: 400, color: colors.scopeRowText, fontSize: '13px' }}>
                      {formatDprCellNumber(totScopeInch)}
                    </td>
                  </React.Fragment>
                );
              })}

              <td style={{ padding: '8px', border: cellBorder, color: colors.scopeRowText, fontWeight: 400 }}>-</td>
            </tr>

            {/* ---------------- 8. UG + AG ACTIVITY WISE PROGRESS % COMPLETED ---------------- */}
            <tr style={{
              background: colors.progRowBg,
              backgroundColor: colors.progRowBg,
              borderTop: `1px solid ${colors.progRowBorder}`,
              borderBottom: `1px solid ${colors.progRowBorder}`,
              height: '34px'
            }}>
              <td colSpan={4} style={{
                padding: '6px 10px',
                border: cellBorder,
                borderRight: metaBorderRight,
                fontWeight: 400,
                fontSize: '12px',
                background: colors.progRowBg,
                backgroundColor: colors.progRowBg,
                color: colors.progRowText,
                textAlign: 'left'
              }}>
                UG + AG Activity wise Progress % Completed
              </td>

              {activityList.map((act) => {
                const isoPctStr = getIsoProgress(act);
                const inchdiaPctStr = getInchdiaProgress(act);

                return (
                  <React.Fragment key={act.key + '_act_prog'}>
                    <td
                      style={{
                        padding: '8px 6px',
                        border: cellBorder,
                        fontWeight: 400,
                        fontSize: '13px',
                        color: colors.progRowText,
                        letterSpacing: '0.3px'
                      }}
                    >
                      {isoPctStr}
                    </td>
                    <td
                      style={{
                        padding: '8px 6px',
                        border: cellBorder,
                        borderRight: groupBorderRight,
                        fontWeight: 400,
                        fontSize: '13px',
                        color: colors.progRowText,
                        letterSpacing: '0.3px'
                      }}
                    >
                      {inchdiaPctStr}
                    </td>
                  </React.Fragment>
                );
              })}

              <td style={{ padding: '8px', border: cellBorder, color: colors.progRowText, fontWeight: 400 }}>-</td>
            </tr>

            {/* ---------------- 9. UG + AG VOID / DELETED (Rev-0,1,2...) ---------------- */}
            <tr style={{
              background: colors.voidRowBg,
              borderTop: `1px solid ${colors.voidRowBorder}`,
              borderBottom: `1px solid ${colors.voidRowBorder}`,
              height: '36px'
            }}>
              <td colSpan={4} style={{
                padding: '8px 12px',
                border: cellBorder,
                borderRight: metaBorderRight,
                fontWeight: 400,
                fontSize: '12.5px',
                color: colors.voidRowText,
                textAlign: 'left'
              }}>
                UG + AG Void, Deleted (Rev-0,1,2...)
              </td>

              {activityList.map((act) => {
                const isActAvail = act.data.is_available;
                const voidIso = isActAvail ? (act.data.ug.void_deleted?.iso_count || 0) + (act.data.ag.void_deleted?.iso_count || 0) : null;
                const voidInch = isActAvail ? (act.data.ug.void_deleted?.inchdia || 0) + (act.data.ag.void_deleted?.inchdia || 0) : null;

                return (
                  <React.Fragment key={act.key + '_void_row'}>
                    <td style={{ padding: '6px', border: cellBorder, fontWeight: 400, color: colors.voidRowText }}>
                      {formatDprCellNumber(voidIso)}
                    </td>
                    <td style={{ padding: '6px', border: cellBorder, borderRight: groupBorderRight, fontWeight: 400, color: colors.voidRowText }}>
                      {formatDprCellNumber(voidInch)}
                    </td>
                  </React.Fragment>
                );
              })}

              <td style={{ padding: '6px', border: cellBorder, color: colors.voidRowText, fontWeight: 400 }}>-</td>
            </tr>

            {/* ---------------- 10. UG + AG FRESH & REVISION & VOID ---------------- */}
            <tr style={{
              background: colors.finalRowBg,
              backgroundColor: colors.finalRowBg,
              borderTop: `1px solid ${colors.finalRowBorder}`,
              borderBottom: `1px solid ${colors.finalRowBorder}`,
              height: '34px'
            }}>
              <td colSpan={4} style={{
                padding: '6px 10px',
                border: cellBorder,
                borderRight: metaBorderRight,
                fontWeight: 400,
                fontSize: '12.5px',
                background: colors.finalRowBg,
                backgroundColor: colors.finalRowBg,
                color: colors.finalRowText,
                textAlign: 'left'
              }}>
                UG + AG Fresh & Revision & Void
              </td>

              {activityList.map((act) => {
                const isActAvail = act.data.is_available;
                const grandIso = isActAvail ? (act.data.ug.fresh?.iso_count || 0) +
                  (act.data.ug.revision?.iso_count || 0) +
                  (act.data.ug.void_deleted?.iso_count || 0) +
                  (act.data.ag.fresh?.iso_count || 0) +
                  (act.data.ag.revision?.iso_count || 0) +
                  (act.data.ag.void_deleted?.iso_count || 0) : null;

                const grandInch = isActAvail ? (act.data.ug.fresh?.inchdia || 0) +
                  (act.data.ug.revision?.inchdia || 0) +
                  (act.data.ug.void_deleted?.inchdia || 0) +
                  (act.data.ag.fresh?.inchdia || 0) +
                  (act.data.ag.revision?.inchdia || 0) +
                  (act.data.ag.void_deleted?.inchdia || 0) : null;

                return (
                  <React.Fragment key={act.key + '_grand_tot'}>
                    <td style={{ padding: '8px 6px', border: cellBorder, fontWeight: 400, color: colors.finalRowText, fontSize: '13px' }}>
                      {formatDprCellNumber(grandIso)}
                    </td>
                    <td style={{ padding: '8px 6px', border: cellBorder, borderRight: groupBorderRight, fontWeight: 400, color: colors.finalRowText, fontSize: '13px' }}>
                      {formatDprCellNumber(grandInch)}
                    </td>
                  </React.Fragment>
                );
              })}

              <td style={{ padding: '8px', border: cellBorder, color: colors.finalRowText, fontWeight: 400 }}>-</td>
            </tr>

            {/* ==================== SECTION DIVIDER 1 ==================== */}
            <tr className="dpr-major-divider">
              <td colSpan={17} style={{ height: '4px', background: colors.dividerNavy, padding: 0, border: 'none' }} />
            </tr>

            {/* ==================== 11. HOLD (BY ENGG TEAM) SECTION ==================== */}
            {/* Hold UG Row */}
            <tr ref={holdSectionRef} style={{ background: colors.whiteRowBg, height: '34px' }}>
              {/* Hold Section Header Label (Spans 3 rows: UG, AG, Total) */}
              <td
                rowSpan={3}
                style={{
                  padding: '8px',
                  border: cellBorder,
                  borderRight: cellBorder,
                  fontWeight: 700,
                  fontSize: '12.5px',
                  color: colors.holdLabelText,
                  background: colors.holdLabelBg,
                  backgroundColor: colors.holdLabelBg,
                  verticalAlign: 'middle',
                  textAlign: 'center',
                  lineHeight: '1.25',
                  boxSizing: 'border-box',
                  overflow: 'visible'
                }}
              >
                <div>Hold</div>
                <div style={{ fontSize: '11px', fontWeight: 700 }}>(By Engg Team)</div>
              </td>

              {/* Merged UG Label (Spans Cols 2-4: Scope, Fresh/Rev) */}
              <td
                colSpan={3}
                style={{
                  padding: '6px 10px',
                  border: cellBorder,
                  borderRight: metaBorderRight,
                  fontWeight: 400,
                  fontSize: '12.5px',
                  color: colors.textPrimary,
                  background: colors.whiteRowBg,
                  textAlign: 'center'
                }}
              >
                UG
              </td>

              {/* 6 Activities Hold UG */}
              {activityList.map((act) => {
                const actData = dprHold?.[act.key]?.ug;
                return (
                  <React.Fragment key={act.key + '_hold_ug'}>
                    <td style={{ padding: '6px', border: cellBorder, color: colors.textPrimary, fontWeight: 400 }}>
                      {formatDprCellNumber(actData?.iso_sheets ?? 0)}
                    </td>
                    <td style={{ padding: '6px', border: cellBorder, borderRight: groupBorderRight, color: colors.textPrimary, fontWeight: 400 }}>
                      {formatDprCellNumber(actData?.inchdia ?? 0)}
                    </td>
                  </React.Fragment>
                );
              })}

              <td style={{ padding: '6px', border: cellBorder, color: colors.textSecondary, fontWeight: 400 }}>-</td>
            </tr>

            {/* Hold AG Row */}
            <tr style={{ background: colors.whiteRowBg, height: '34px' }}>
              {/* Merged AG Label (Spans Cols 2-4: Scope, Fresh/Rev) */}
              <td
                colSpan={3}
                style={{
                  padding: '6px 10px',
                  border: cellBorder,
                  borderRight: metaBorderRight,
                  fontWeight: 400,
                  fontSize: '12.5px',
                  color: colors.textPrimary,
                  background: colors.whiteRowBg,
                  textAlign: 'center'
                }}
              >
                AG
              </td>

              {/* 6 Activities Hold AG */}
              {activityList.map((act) => {
                const actData = dprHold?.[act.key]?.ag;
                return (
                  <React.Fragment key={act.key + '_hold_ag'}>
                    <td style={{ padding: '6px', border: cellBorder, color: colors.textPrimary, fontWeight: 400 }}>
                      {formatDprCellNumber(actData?.iso_sheets ?? 0)}
                    </td>
                    <td style={{ padding: '6px', border: cellBorder, borderRight: groupBorderRight, color: colors.textPrimary, fontWeight: 400 }}>
                      {formatDprCellNumber(actData?.inchdia ?? 0)}
                    </td>
                  </React.Fragment>
                );
              })}

              <td style={{ padding: '6px', border: cellBorder, color: colors.textSecondary, fontWeight: 400 }}>-</td>
            </tr>

            {/* Hold Total Row */}
            <tr style={{
              background: colors.totalGreenRowBg,
              borderTop: `1px solid ${colors.totalGreenBorder}`,
              borderBottom: `1px solid ${colors.totalGreenBorder}`,
              height: '36px'
            }}>
              {/* Merged Total Label (Spans Cols 2-4: Scope, Fresh/Rev) */}
              <td
                colSpan={3}
                style={{
                  padding: '6px 10px',
                  border: cellBorder,
                  borderRight: metaBorderRight,
                  fontWeight: 400,
                  fontSize: '12.5px',
                  color: colors.totalGreenText,
                  textAlign: 'center'
                }}
              >
                Total
              </td>

              {/* 6 Activities Hold Total */}
              {activityList.map((act) => {
                const actData = dprHold?.[act.key]?.total;
                return (
                  <React.Fragment key={act.key + '_hold_tot'}>
                    <td style={{ padding: '6px', border: cellBorder, color: colors.totalGreenText, fontWeight: 400 }}>
                      {formatDprCellNumber(actData?.iso_sheets ?? 0)}
                    </td>
                    <td style={{ padding: '6px', border: cellBorder, borderRight: groupBorderRight, color: colors.totalGreenText, fontWeight: 400 }}>
                      {formatDprCellNumber(actData?.inchdia ?? 0)}
                    </td>
                  </React.Fragment>
                );
              })}

              <td style={{ padding: '6px', border: cellBorder, color: colors.totalGreenText, fontWeight: 400 }}>-</td>
            </tr>

            {/* ==================== SECTION DIVIDER 2 ==================== */}
            <tr className="dpr-major-divider">
              <td colSpan={17} style={{ height: '4px', background: colors.dividerNavy, padding: 0, border: 'none' }} />
            </tr>

            {/* ==================== 12. FIELD MARKUP PENDING (BY SITE) SECTION ==================== */}
            {/* FMP UG Row */}
            <tr ref={fmpSectionRef} style={{ background: colors.whiteRowBg, height: '34px' }}>
              {/* FMP Section Header Label (Spans 3 rows: UG, AG, Total) */}
              <td
                rowSpan={3}
                style={{
                  padding: '8px',
                  border: cellBorder,
                  borderRight: cellBorder,
                  fontWeight: 700,
                  fontSize: '12px',
                  color: colors.fmpLabelText,
                  background: colors.fmpLabelBg,
                  backgroundColor: colors.fmpLabelBg,
                  verticalAlign: 'middle',
                  textAlign: 'center',
                  lineHeight: '1.25',
                  boxSizing: 'border-box',
                  overflow: 'visible'
                }}
              >
                <div>Field Markup Pending</div>
                <div style={{ fontSize: '11px', fontWeight: 700 }}>(By Site)</div>
              </td>

              {/* Merged UG Label (Spans Cols 2-4: Scope, Fresh/Rev) */}
              <td
                colSpan={3}
                style={{
                  padding: '6px 10px',
                  border: cellBorder,
                  borderRight: metaBorderRight,
                  fontWeight: 400,
                  fontSize: '12.5px',
                  color: colors.textPrimary,
                  background: colors.whiteRowBg,
                  textAlign: 'center'
                }}
              >
                UG
              </td>

              {/* 6 Activities FMP UG */}
              {activityList.map((act) => {
                const actData = dprFieldMarkupPending?.[act.key]?.ug ?? dprFieldMarkupPending?.fmr?.ug ?? dprFieldMarkupPending?.rel?.ug ?? dprFieldMarkupPending?.ug;
                return (
                  <React.Fragment key={act.key + '_fmp_ug'}>
                    <td style={{ padding: '6px', border: cellBorder, color: colors.textPrimary, fontWeight: 400 }}>
                      {formatDprCellNumber(actData?.iso_sheets ?? actData?.iso_count ?? 0)}
                    </td>
                    <td style={{ padding: '6px', border: cellBorder, borderRight: groupBorderRight, color: colors.textPrimary, fontWeight: 400 }}>
                      {formatDprCellNumber(actData?.inchdia ?? 0)}
                    </td>
                  </React.Fragment>
                );
              })}

              <td style={{ padding: '6px', border: cellBorder, color: colors.textSecondary, fontWeight: 400 }}>-</td>
            </tr>

            {/* FMP AG Row */}
            <tr style={{ background: colors.whiteRowBg, height: '34px' }}>
              {/* Merged AG Label (Spans Cols 2-4: Scope, Fresh/Rev) */}
              <td
                colSpan={3}
                style={{
                  padding: '6px 10px',
                  border: cellBorder,
                  borderRight: metaBorderRight,
                  fontWeight: 400,
                  fontSize: '12.5px',
                  color: colors.textPrimary,
                  background: colors.whiteRowBg,
                  textAlign: 'center'
                }}
              >
                AG
              </td>

              {/* 6 Activities FMP AG */}
              {activityList.map((act) => {
                const actData = dprFieldMarkupPending?.[act.key]?.ag ?? dprFieldMarkupPending?.fmr?.ag ?? dprFieldMarkupPending?.rel?.ag ?? dprFieldMarkupPending?.ag;
                return (
                  <React.Fragment key={act.key + '_fmp_ag'}>
                    <td style={{ padding: '6px', border: cellBorder, color: colors.textPrimary, fontWeight: 400 }}>
                      {formatDprCellNumber(actData?.iso_sheets ?? actData?.iso_count ?? 0)}
                    </td>
                    <td style={{ padding: '6px', border: cellBorder, borderRight: groupBorderRight, color: colors.textPrimary, fontWeight: 400 }}>
                      {formatDprCellNumber(actData?.inchdia ?? 0)}
                    </td>
                  </React.Fragment>
                );
              })}

              <td style={{ padding: '6px', border: cellBorder, color: colors.textSecondary, fontWeight: 400 }}>-</td>
            </tr>

            {/* FMP Total Row */}
            <tr style={{
              background: colors.totalGreenRowBg,
              borderTop: `1px solid ${colors.totalGreenBorder}`,
              borderBottom: `1px solid ${colors.totalGreenBorder}`,
              height: '36px'
            }}>
              {/* Merged Total Label (Spans Cols 2-4: Scope, Fresh/Rev) */}
              <td
                colSpan={3}
                style={{
                  padding: '6px 10px',
                  border: cellBorder,
                  borderRight: metaBorderRight,
                  fontWeight: 400,
                  fontSize: '12.5px',
                  color: colors.totalGreenText,
                  textAlign: 'center'
                }}
              >
                Total
              </td>

              {/* 6 Activities FMP Total: Total Pending ISO Sheets = UG Pending ISO Sheets + AG Pending ISO Sheets, Total Pending InchDia = UG Pending InchDia + AG Pending InchDia */}
              {activityList.map((act) => {
                const ugData = dprFieldMarkupPending?.[act.key]?.ug ?? dprFieldMarkupPending?.fmr?.ug ?? dprFieldMarkupPending?.rel?.ug ?? dprFieldMarkupPending?.ug;
                const agData = dprFieldMarkupPending?.[act.key]?.ag ?? dprFieldMarkupPending?.fmr?.ag ?? dprFieldMarkupPending?.rel?.ag ?? dprFieldMarkupPending?.ag;
                const totData = dprFieldMarkupPending?.[act.key]?.total ?? dprFieldMarkupPending?.fmr?.total ?? dprFieldMarkupPending?.rel?.total ?? dprFieldMarkupPending?.total;
                
                const ugIso = Number(ugData?.iso_sheets ?? ugData?.iso_count ?? 0);
                const agIso = Number(agData?.iso_sheets ?? agData?.iso_count ?? 0);
                const totIso = (totData?.iso_sheets !== undefined && totData?.iso_sheets !== null)
                  ? Number(totData.iso_sheets)
                  : (ugIso + agIso);

                const ugInch = Number(ugData?.inchdia ?? 0);
                const agInch = Number(agData?.inchdia ?? 0);
                const totInch = (totData?.inchdia !== undefined && totData?.inchdia !== null)
                  ? Number(totData.inchdia)
                  : (ugInch + agInch);

                return (
                  <React.Fragment key={act.key + '_fmp_tot'}>
                    <td style={{ padding: '6px', border: cellBorder, color: colors.totalGreenText, fontWeight: 400 }}>
                      {formatDprCellNumber(totIso)}
                    </td>
                    <td style={{ padding: '6px', border: cellBorder, borderRight: groupBorderRight, color: colors.totalGreenText, fontWeight: 400 }}>
                      {formatDprCellNumber(totInch)}
                    </td>
                  </React.Fragment>
                );
              })}

              <td style={{ padding: '6px', border: cellBorder, color: colors.totalGreenText, fontWeight: 400 }}>-</td>
            </tr>
            </>
            )}
          </tbody>
        </table>
      </div>

      {/* ==================== EDIT PROJECT SCOPE MODAL ==================== */}
      <EditScopeModal
        isOpen={isModalOpen}
        onClose={handleCloseModal}
        projectName={projectName}
        displayAgScope={displayAgScope}
        displayUgScope={displayUgScope}
        excelAgScope={excelAgScope}
        excelUgScope={excelUgScope}
        excelTotalScope={excelTotalScope}
        onSaveManualScope={onSaveManualScope}
        onResetManualScope={onResetManualScope}
        theme={theme}
      />

      {localToast && (
        <Toast toast={localToast} onClose={() => setLocalToast(null)} />
      )}

    </div>
  );
}
