import React, { useState, useRef } from 'react';
import { Edit2, Table2, Calendar } from 'lucide-react';
import { getCurrentFormattedDate } from '../utils/dateTime.js';
import EditScopeModal from './EditScopeModal.jsx';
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

export function formatTableNumber(val) {
  return formatIndianNumber(val, { blankZero: true });
}

export function parseIndianNumber(str) {
  if (!str) return 0;
  const clean = String(str).replace(/[^0-9.]/g, '');
  const parsed = parseFloat(clean);
  return isNaN(parsed) ? 0 : parsed;
}

export function PlusMinusControl({ isExpanded, theme = 'light' }) {
  const isDark = theme === 'dark';
  return (
    <span
      className="cpsc-plus-minus-control"
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: '18px',
        height: '18px',
        borderRadius: '4px',
        background: isExpanded ? '#0284C7' : (isDark ? '#0B2A4A' : '#E0F2FE'),
        color: isExpanded ? '#FFFFFF' : (isDark ? '#38BDF8' : '#0369A1'),
        fontWeight: 900,
        fontSize: '13px',
        lineHeight: '1',
        marginRight: '8px',
        border: isExpanded ? '1px solid #0284C7' : (isDark ? '1px solid #0284C7' : '1px solid #BAE6FD'),
        userSelect: 'none',
        flexShrink: 0,
        boxShadow: isExpanded ? '0 1px 3px rgba(2, 132, 199, 0.35)' : 'none',
        transition: 'all 0.18s ease'
      }}
      aria-hidden="true"
    >
      {isExpanded ? '−' : '+'}
    </span>
  );
}

export default function CpscDashboardTable({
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
  theme = 'light'
}) {
  const isDark = theme === 'dark';

  // Single source of truth scope resolution:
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

  if (resolvedTotal === null && (displayAgScope !== null || displayUgScope !== null)) {
    resolvedTotal = (Number(displayAgScope) || 0) + (Number(displayUgScope) || 0);
  }

  const displayTotalScope = resolvedTotal;
  const isScopePersisted = displayTotalScope !== null && displayTotalScope !== undefined && !isNaN(Number(displayTotalScope)) && Number(displayTotalScope) >= 0;

  // Modal state for Edit Project Scope
  const [isModalOpen, setIsModalOpen] = useState(false);
  const handleOpenEditModal = () => setIsModalOpen(true);
  const handleCloseModal = () => setIsModalOpen(false);

  const tableContainerRef = useRef(null);


  // Expand / Collapse states matching user specifications:
  // UG and AG default expanded (true), totals & progress summary groups default collapsed (false)
  const [isUgExpanded, setIsUgExpanded] = useState(true);
  const [isAgExpanded, setIsAgExpanded] = useState(true);
  const [isAgUgTotalExpanded, setIsAgUgTotalExpanded] = useState(false);
  const [isProgressExpanded, setIsProgressExpanded] = useState(false);
  const [isVoidExpanded, setIsVoidExpanded] = useState(false);
  const [isGrandTotalExpanded, setIsGrandTotalExpanded] = useState(false);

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
    { key: 'rel', title: 'Engg Released ISO', data: relData },
    { key: 'fmr', title: 'Field Markup Received from Site', data: fmrData },
    { key: 'spoolgen', title: 'Spooling Completed', data: spoolgenData },
    { key: 'checking', title: 'Spoolgen ISO Checking', data: checkingData },
    { key: 'ealps', title: 'eALPS Uploading', data: ealpsData },
    { key: 'issued', title: 'Issued Status', data: issuedData }
  ];

  // Calculate Activity % w.r.t Total Scope
  const calcProgressPct = (actInchDia, isAvailable = true) => {
    if (!isAvailable || actInchDia === null || actInchDia === undefined) return '-';
    if (!displayTotalScope || Number(displayTotalScope) <= 0) return '-';
    const rawPct = (Number(actInchDia || 0) / Number(displayTotalScope)) * 100.0;
    const finalPct = Math.min(rawPct, 100.0);
    return formatPercentage(finalPct, { decimals: 1 });
  };

  // Base Project Scope ISO Sheets = Received Engg LOTs (REL) Total Scope ISO Sheets
  const relBaseIso = (relData.ug.fresh?.iso_count || 0) +
    (relData.ug.revision?.iso_count || 0) +
    (relData.ag.fresh?.iso_count || 0) +
    (relData.ag.revision?.iso_count || 0);

  const calcIsoProgressPct = (actIso, isAvailable = true) => {
    if (!isAvailable || actIso === null || actIso === undefined) return '-';
    if (!relBaseIso || relBaseIso <= 0) return '-';
    const rawPct = (Number(actIso || 0) / relBaseIso) * 100.0;
    const finalPct = Math.min(rawPct, 100.0);
    return formatPercentage(finalPct, { decimals: 1 });
  };

  const relUgBaseIso = (relData.ug.fresh?.iso_count || 0) + (relData.ug.revision?.iso_count || 0);
  const calcUgIsoProgressPct = (actIso, isAvailable = true, actRaw = null, actUg = null) => {
    if (!isAvailable || actIso === null || actIso === undefined) return '-';
    const backendVal = actRaw?.ug_iso_weighted_progress ?? actUg?.ug_iso_weighted_progress ?? actUg?.iso_weighted_progress_pct;
    if (backendVal !== null && backendVal !== undefined) {
      return formatPercentage(Number(backendVal), { decimals: 1 });
    }
    if (!relUgBaseIso || relUgBaseIso <= 0) return '-';
    const rawPct = (Number(actIso || 0) / relUgBaseIso) * 100.0;
    const actualPct = Math.min(rawPct, 100.0);
    const weightedPct = Math.min(actualPct * 0.5, 50.0);
    return formatPercentage(weightedPct, { decimals: 1 });
  };

  const relAgBaseIso = (relData.ag.fresh?.iso_count || 0) + (relData.ag.revision?.iso_count || 0);
  const calcAgIsoProgressPct = (actIso, isAvailable = true, actRaw = null, actAg = null) => {
    if (!isAvailable || actIso === null || actIso === undefined) return '-';
    const backendVal = actRaw?.ag_iso_weighted_progress ?? actAg?.ag_iso_weighted_progress ?? actAg?.iso_weighted_progress_pct;
    if (backendVal !== null && backendVal !== undefined) {
      return formatPercentage(Number(backendVal), { decimals: 1 });
    }
    if (!relAgBaseIso || relAgBaseIso <= 0) return '-';
    const rawPct = (Number(actIso || 0) / relAgBaseIso) * 100.0;
    const actualPct = Math.min(rawPct, 100.0);
    const weightedPct = Math.min(actualPct * 0.5, 50.0);
    return formatPercentage(weightedPct, { decimals: 1 });
  };

  const calcUgInchProgressPct = (actInchDia, isAvailable = true, actRaw = null, actUg = null) => {
    if (!isAvailable || actInchDia === null || actInchDia === undefined) return '-';
    const backendVal = actRaw?.ug_inchdia_weighted_progress ?? actUg?.ug_inchdia_weighted_progress ?? actUg?.weighted_progress_pct;
    if (backendVal !== null && backendVal !== undefined) {
      return formatPercentage(Number(backendVal), { decimals: 1 });
    }
    if (!displayUgScope || Number(displayUgScope) <= 0) return '-';
    const rawPct = (Number(actInchDia || 0) / Number(displayUgScope)) * 100.0;
    const actualPct = Math.min(rawPct, 100.0);
    const weightedPct = Math.min(actualPct * 0.5, 50.0);
    return formatPercentage(weightedPct, { decimals: 1 });
  };

  const calcAgInchProgressPct = (actInchDia, isAvailable = true, actRaw = null, actAg = null) => {
    if (!isAvailable || actInchDia === null || actInchDia === undefined) return '-';
    const backendVal = actRaw?.ag_inchdia_weighted_progress ?? actAg?.ag_inchdia_weighted_progress ?? actAg?.weighted_progress_pct;
    if (backendVal !== null && backendVal !== undefined) {
      return formatPercentage(Number(backendVal), { decimals: 1 });
    }
    if (!displayAgScope || Number(displayAgScope) <= 0) return '-';
    const rawPct = (Number(actInchDia || 0) / Number(displayAgScope)) * 100.0;
    const actualPct = Math.min(rawPct, 100.0);
    const weightedPct = Math.min(actualPct * 0.5, 50.0);
    return formatPercentage(weightedPct, { decimals: 1 });
  };

  // Dynamic rowSpan for the leftmost Project cell:
  // UG rows: 3 if expanded (Fresh, Rev, Total) or 1 if collapsed (Total)
  // AG rows: 3 if expanded (Fresh, Rev, Total) or 1 if collapsed (Total)
  // Combined AG+UG rows: 3 if expanded (Fresh, Rev, Total) or 1 if collapsed (Total)
  const ugRowCount = isUgExpanded ? 3 : 1;
  const agRowCount = isAgExpanded ? 3 : 1;
  const agUgTotalRowCount = isAgUgTotalExpanded ? 3 : 1;
  const projectRowSpan = ugRowCount + agRowCount + agUgTotalRowCount;

  return (
    <div
      ref={tableContainerRef}
      style={{
        width: '100%',
        marginBottom: '24px',
        fontFamily: "'Poppins', Arial, sans-serif"
      }}
    >
      {/* Top Controls Toolbar for Scope Summary & Edit */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '14px',
        background: 'var(--bg-card, #ffffff)',
        padding: '16px 22px',
        borderTopLeftRadius: '16px',
        borderTopRightRadius: '16px',
        border: '1px solid var(--border-color)',
        borderBottom: '2px solid var(--accent-cyan, #06B6D4)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div className="colorful-icon-box colorful-icon-box-purple" style={{ width: '38px', height: '38px', flexShrink: 0 }}>
            <Table2 size={20} />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
            <span style={{
              color: 'var(--text-primary)',
              fontSize: '18px',
              fontWeight: 800,
              letterSpacing: '-0.3px',
              lineHeight: 1.2
            }}>
              SPOOLING PROGRESS - {projectName || 'PROJECT OVERVIEW'}
            </span>
            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: '12.5px',
              fontWeight: 600,
              color: 'var(--text-muted)'
            }}>
              <Calendar size={13} style={{ color: 'var(--accent-cyan, #06B6D4)', flexShrink: 0 }} />
              <span>DATE: <strong style={{ color: 'var(--text-primary)', fontWeight: 700 }}>{getCurrentFormattedDate().toUpperCase()}</strong></span>
            </div>
          </div>
        </div>

        {/* Scope Summary & Edit Scope Toolbar Controls (Single Source of Truth) */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
          <div style={{ fontSize: '13px', color: 'var(--text-secondary, #475569)', fontWeight: 600 }}>
            AG Scope: <strong style={{ color: '#0284C7', fontWeight: 800 }}>{displayAgScope !== null && displayAgScope !== undefined ? formatIndianNumber(displayAgScope) : '-'}</strong>
          </div>
          <div style={{ fontSize: '13px', color: 'var(--text-secondary, #475569)', fontWeight: 600 }}>
            UG Scope: <strong style={{ color: '#059669', fontWeight: 800 }}>{displayUgScope !== null && displayUgScope !== undefined ? formatIndianNumber(displayUgScope) : '-'}</strong>
          </div>
          <div style={{ fontSize: '13px', color: 'var(--text-secondary, #475569)', fontWeight: 600 }}>
            Overall Scope: <strong style={{ color: '#D97706', fontSize: '14px', fontWeight: 800 }}>{displayTotalScope !== null && displayTotalScope !== undefined ? formatIndianNumber(displayTotalScope) : '-'}</strong>
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={handleOpenEditModal}
              style={{
                background: 'var(--bg-input, #1E293B)',
                color: 'var(--text-primary, #FFFFFF)',
                border: '1px solid var(--border-color, #475569)',
                borderRadius: '6px',
                padding: '6px 12px',
                fontSize: '12.5px',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                transition: 'all 0.2s ease'
              }}
              onMouseEnter={(e) => { e.currentTarget.style.borderColor = 'var(--accent-cyan, #06B6D4)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.borderColor = 'var(--border-color, #475569)'; }}
            >
              <Edit2 size={14} />
              <span>Edit Scope</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Spooling Progress Table */}
      <div style={{
        overflowX: 'auto',
        background: 'var(--bg-card, #FFFFFF)',
        border: '1px solid var(--border-color)',
        borderTop: 'none',
        borderBottomLeftRadius: '16px',
        borderBottomRightRadius: '16px',
        boxShadow: 'var(--shadow-card)'
      }}>
        <table className="cpsc-spooling-table" style={{
          width: '100%',
          borderCollapse: 'collapse',
          fontSize: '13px',
          fontFamily: "'Poppins', Arial, sans-serif",
          textAlign: 'center'
        }}>
          {/* ==================== TABLE HEADERS (4 EXCEL-STYLE ROWS) ==================== */}
          <thead>
            {/* ROW 1: FULL-WIDTH DARK NAVY TITLE ROW */}
            <tr className="header-title-row" style={{ background: '#1F4E79', color: '#FFFFFF', fontWeight: 800 }}>
              <th
                colSpan={16}
                style={thStyle({
                  background: '#1F4E79',
                  color: '#FFFFFF',
                  fontSize: '14px',
                  fontWeight: 800,
                  letterSpacing: '0.4px',
                  textDecoration: 'underline',
                  textUnderlineOffset: '3px',
                  padding: '7px 10px',
                  borderColor: '#0F2744',
                  borderBottom: '1px solid #0F2744'
                })}
              >
                CPSC STATUS - {projectName || 'PROJECT'}
              </th>
            </tr>

            {/* ROW 2: PROJECT BANNER + 6 LIGHT-BLUE ACTIVITY HEADINGS */}
            <tr className="header-primary-row" style={{ background: '#BDD7EE', color: '#0F2744', fontWeight: 800 }}>
              <th
                colSpan={4}
                className="header-project-banner"
                style={thStyle({
                  background: '#BDD7EE',
                  color: '#000000',
                  fontSize: '12.5px',
                  fontWeight: 800,
                  padding: '7px 8px',
                  borderRight: '1.5px solid #1F4E79',
                  borderBottom: '1px solid #1F4E79'
                })}
              >
                {projectName || 'PROJECT'}
              </th>

              {/* 6 Activity Major Headings (Light Blue) */}
              {activityList.map((act) => (
                <th
                  key={act.key}
                  colSpan={2}
                  className="activity-main-header"
                  style={{
                    ...thStyle(),
                    background: '#BDD7EE',
                    color: '#0F2744',
                    fontSize: '12.5px',
                    fontWeight: 800,
                    padding: '7px 8px',
                    borderRight: '1.5px solid #1F4E79',
                    borderBottom: '1px solid #1F4E79'
                  }}
                >
                  {act.title}
                </th>
              ))}
            </tr>

            {/* ROW 3: PROGRESS ROW (% w.r.t. Scope + Stage Percentages) */}
            <tr className="header-prog-row" style={{ background: '#1F4E79', color: '#FFFFFF' }}>
              <th
                colSpan={4}
                className="header-prog-label"
                style={thStyle({
                  background: '#1F4E79',
                  color: '#FFFFFF',
                  fontSize: '12px',
                  fontWeight: 800,
                  padding: '5px 8px',
                  borderColor: '#0F2744',
                  borderRight: '1.5px solid #0F2744',
                  borderBottom: '1px solid #0F2744'
                })}
              >
                % w.r.t. Scope
              </th>
              {activityList.map((act) => {
                const actLatestInchDia = (act.data.ug.fresh?.inchdia || 0) +
                  (act.data.ug.revision?.inchdia || 0) +
                  (act.data.ag.fresh?.inchdia || 0) +
                  (act.data.ag.revision?.inchdia || 0);

                const pctStr = calcProgressPct(actLatestInchDia);

                return (
                  <th
                    key={act.key + '_prog'}
                    colSpan={2}
                    style={{
                      ...thStyle(),
                      background: '#1F4E79',
                      color: '#FFFFFF',
                      fontSize: '12.5px',
                      fontWeight: 800,
                      padding: '5px 6px',
                      borderColor: '#0F2744',
                      borderRight: '1.5px solid #0F2744',
                      borderBottom: '1px solid #0F2744'
                    }}
                  >
                    {pctStr}
                  </th>
                );
              })}
            </tr>

            {/* ROW 4: SUB-COLUMN HEADERS (Project | AG / UG | Overall Scope ID | Fresh / Revision | No of ISO Sheet | Inch Dia) */}
            <tr className="header-subcols-row" style={{ background: '#DDEBF7', color: '#000000', fontWeight: 800, fontSize: '11.5px' }}>
              <th style={{ ...thStyle(), width: '130px', background: '#DDEBF7', color: '#000000', fontWeight: 800, borderRight: '1px solid #334155', borderBottom: '2px solid #1F4E79' }}>
                Project
              </th>
              <th style={{ ...thStyle(), width: '90px', background: '#DDEBF7', color: '#000000', fontWeight: 800, borderRight: '1px solid #334155', borderBottom: '2px solid #1F4E79' }}>
                AG / UG
              </th>
              <th style={{ ...thStyle(), width: '140px', background: '#DDEBF7', color: '#000000', fontWeight: 800, borderRight: '1px solid #334155', borderBottom: '2px solid #1F4E79' }}>
                Overall Scope ID
              </th>
              <th style={{ ...thStyle(), width: '120px', background: '#DDEBF7', color: '#000000', fontWeight: 800, borderRight: '1.5px solid #1F4E79', borderBottom: '2px solid #1F4E79' }}>
                Fresh / Revision
              </th>
              {activityList.map((act) => (
                <React.Fragment key={act.key + '_subcols'}>
                  <th style={{ ...thStyle(), width: '85px', background: '#DDEBF7', color: '#000000', fontWeight: 800, borderRight: '1px solid #334155', borderBottom: '2px solid #1F4E79' }}>
                    No of ISO Sheet
                  </th>
                  <th style={{ ...thStyle(), width: '95px', background: '#DDEBF7', color: '#000000', fontWeight: 800, borderRight: '1.5px solid #1F4E79', borderBottom: '2px solid #1F4E79' }}>
                    Inch Dia
                  </th>
                </React.Fragment>
              ))}
            </tr>
          </thead>

          {/* ==================== TABLE BODY ==================== */}
          <tbody>
            {/* ==================== 1. UG SECTION ==================== */}
            {isUgExpanded ? (
              <>
                {/* 1.1 UG Fresh */}
                <tr className="row-ug-fresh" style={{ background: '#FFFFFF' }}>
                  {/* Project Name (Spans all rows in the combined UG + AG + AG+UG Total group) */}
                  <td
                    rowSpan={projectRowSpan}
                    className="cell-project"
                    style={{
                      ...tdStyle(),
                      fontWeight: 800,
                      fontSize: '14.5px',
                      color: '#000000',
                      background: '#FFFFFF',
                      borderRight: '1.5px solid #334155',
                      verticalAlign: 'middle',
                      textAlign: 'center'
                    }}
                  >
                    {projectName || 'Project'}
                  </td>

                  {/* UG Label */}
                  <td
                    rowSpan={2}
                    className="cell-ug-badge"
                    style={{
                      ...tdStyle(),
                      fontWeight: 800,
                      color: '#000000',
                      background: '#FFFFFF',
                      borderRight: '1.5px solid #334155'
                    }}
                  >
                    UG
                  </td>

                  {/* UG Overall Scope ID */}
                  <td
                    rowSpan={2}
                    className="cell-scope-id"
                    style={{
                      ...tdStyle(),
                      background: '#FFFFFF',
                      padding: '6px 8px',
                      borderRight: '1.5px solid #334155',
                      fontWeight: 800,
                      color: '#000000',
                      fontSize: '13.5px'
                    }}
                  >
                    {displayUgScope !== null && displayUgScope !== undefined ? formatTableNumber(displayUgScope) : '-'}
                  </td>

                  {/* Fresh Label */}
                  <td className="cell-fresh-label" style={{ ...tdStyle(), fontWeight: 700, color: '#111827', borderRight: '2px solid #005691' }}>
                    Fresh
                  </td>

                  {/* Activity Columns for UG Fresh */}
                  {activityList.map((act) => (
                    <React.Fragment key={act.key + '_ug_fresh'}>
                      <td style={tdStyle()}>
                        {formatTableNumber(act.data.is_available !== false && act.data.ug.is_available !== false ? act.data.ug.fresh?.iso_count : null)}
                      </td>
                      <td style={{ ...tdStyle(), fontWeight: 600, borderRight: '1.5px solid #94A3B8' }}>
                        {formatTableNumber(act.data.is_available !== false && act.data.ug.is_available !== false ? act.data.ug.fresh?.inchdia : null)}
                      </td>
                    </React.Fragment>
                  ))}
                </tr>

                {/* 1.2 UG Revision */}
                <tr className="row-ug-rev" style={{ background: '#FFFFFF' }}>
                  <td className="cell-rev-label" style={{ ...tdStyle(), fontWeight: 700, color: '#111827', borderRight: '2px solid #005691' }}>
                    Revision
                  </td>

                  {activityList.map((act) => (
                    <React.Fragment key={act.key + '_ug_rev'}>
                      <td style={tdStyle()}>
                        {formatTableNumber(act.data.is_available !== false && act.data.ug.is_available !== false ? act.data.ug.revision?.iso_count : null)}
                      </td>
                      <td style={{ ...tdStyle(), fontWeight: 600, borderRight: '1.5px solid #94A3B8' }}>
                        {formatTableNumber(act.data.is_available !== false && act.data.ug.is_available !== false ? act.data.ug.revision?.inchdia : null)}
                      </td>
                    </React.Fragment>
                  ))}
                </tr>

                {/* 1.3 UG-Total Summary Row (Excel Green #E2EFDA) with + / − control */}
                <tr className="row-ug-total" style={{ background: '#E2EFDA', fontWeight: 800, color: '#000000' }}>
                  <td
                    colSpan={2}
                    onClick={() => setIsUgExpanded(prev => !prev)}
                    style={{
                      ...tdStyle(),
                      cursor: 'pointer',
                      textAlign: 'left',
                      paddingLeft: '12px',
                      fontWeight: 800,
                      fontSize: '12.5px',
                      color: '#000000',
                      background: '#E2EFDA',
                      borderRight: '1.5px solid #334155'
                    }}
                    title="Click to collapse UG details"
                  >
                    <div style={{ display: 'flex', alignItems: 'center' }}>
                      <PlusMinusControl isExpanded={true} theme={theme} />
                      <span>UG-Total</span>
                    </div>
                  </td>

                  <td style={{ ...tdStyle(), fontWeight: 800, color: '#000000', background: '#E2EFDA', borderRight: '2px solid #1F4E79' }}>
                    Total
                  </td>

                  {activityList.map((act) => {
                    const isActAvail = act.data.is_available !== false && act.data.ug.is_available !== false;
                    const totalIso = isActAvail ? (act.data.ug.fresh?.iso_count || 0) + (act.data.ug.revision?.iso_count || 0) : null;
                    const totalInch = isActAvail ? (act.data.ug.fresh?.inchdia || 0) + (act.data.ug.revision?.inchdia || 0) : null;
                    return (
                      <React.Fragment key={act.key + '_ug_tot'}>
                        <td style={{ ...tdStyle(), fontWeight: 800, color: '#000000', background: '#E2EFDA' }}>
                          {formatTableNumber(totalIso)}
                        </td>
                        <td style={{ ...tdStyle(), fontWeight: 800, color: '#000000', background: '#E2EFDA', borderRight: '1.5px solid #1F4E79' }}>
                          {formatTableNumber(totalInch)}
                        </td>
                      </React.Fragment>
                    );
                  })}
                </tr>
              </>
            ) : (
              /* 1. UG Collapsed Row */
              <tr className="row-ug-total" style={{ background: '#E2EFDA', fontWeight: 800, color: '#000000' }}>
                <td
                  rowSpan={projectRowSpan}
                  className="cell-project"
                  style={{
                    ...tdStyle(),
                    fontWeight: 800,
                    fontSize: '14.5px',
                    color: '#000000',
                    background: '#FFFFFF',
                    borderRight: '1.5px solid #334155',
                    verticalAlign: 'middle',
                    textAlign: 'center'
                  }}
                >
                  {projectName || 'Project'}
                </td>

                <td
                  onClick={() => setIsUgExpanded(prev => !prev)}
                  style={{
                    ...tdStyle(),
                    cursor: 'pointer',
                    textAlign: 'left',
                    paddingLeft: '10px',
                    fontWeight: 800,
                    fontSize: '12.5px',
                    color: '#000000',
                    background: '#E2EFDA',
                    borderRight: '1.5px solid #334155'
                  }}
                  title="Click to expand UG details"
                >
                  <div style={{ display: 'flex', alignItems: 'center' }}>
                    <PlusMinusControl isExpanded={false} theme={theme} />
                    <span>UG</span>
                  </div>
                </td>

                <td style={{ ...tdStyle(), fontWeight: 800, color: '#000000', background: '#E2EFDA', borderRight: '1.5px solid #334155' }}>
                  {displayUgScope !== null && displayUgScope !== undefined ? formatTableNumber(displayUgScope) : '-'}
                </td>

                <td style={{ ...tdStyle(), fontWeight: 800, color: '#000000', background: '#E2EFDA', borderRight: '2px solid #1F4E79' }}>
                  UG-Total
                </td>

                {activityList.map((act) => {
                  const isActAvail = act.data.is_available !== false && act.data.ug.is_available !== false;
                  const totalIso = isActAvail ? (act.data.ug.fresh?.iso_count || 0) + (act.data.ug.revision?.iso_count || 0) : null;
                  const totalInch = isActAvail ? (act.data.ug.fresh?.inchdia || 0) + (act.data.ug.revision?.inchdia || 0) : null;
                  return (
                    <React.Fragment key={act.key + '_ug_tot_c'}>
                      <td style={{ ...tdStyle(), fontWeight: 800, color: '#000000', background: '#E2EFDA' }}>
                        {formatTableNumber(totalIso)}
                      </td>
                      <td style={{ ...tdStyle(), fontWeight: 800, color: '#000000', background: '#E2EFDA', borderRight: '1.5px solid #1F4E79' }}>
                        {formatTableNumber(totalInch)}
                      </td>
                    </React.Fragment>
                  );
                })}
              </tr>
            )}

            {/* ==================== 2. AG SECTION ==================== */}
            {isAgExpanded ? (
              <>
                {/* 2.1 AG Fresh */}
                <tr className="row-ag-fresh" style={{ background: '#FFFFFF' }}>
                  <td
                    rowSpan={2}
                    className="cell-ag-badge"
                    style={{
                      ...tdStyle(),
                      fontWeight: 800,
                      color: '#000000',
                      background: '#FFFFFF',
                      borderRight: '1.5px solid #334155'
                    }}
                  >
                    AG
                  </td>

                  <td
                    rowSpan={2}
                    className="cell-scope-id"
                    style={{
                      ...tdStyle(),
                      background: '#FFFFFF',
                      padding: '6px 8px',
                      borderRight: '1.5px solid #334155',
                      fontWeight: 800,
                      color: '#000000',
                      fontSize: '13.5px'
                    }}
                  >
                    {displayAgScope !== null && displayAgScope !== undefined ? formatTableNumber(displayAgScope) : '-'}
                  </td>

                  <td className="cell-fresh-label" style={{ ...tdStyle(), fontWeight: 700, color: '#000000', borderRight: '2px solid #1F4E79' }}>
                    Fresh
                  </td>

                  {activityList.map((act) => (
                    <React.Fragment key={act.key + '_ag_fresh'}>
                      <td style={tdStyle()}>
                        {formatTableNumber(act.data.is_available !== false && act.data.ag.is_available !== false ? act.data.ag.fresh?.iso_count : null)}
                      </td>
                      <td style={{ ...tdStyle(), fontWeight: 600, borderRight: '1.5px solid #1F4E79' }}>
                        {formatTableNumber(act.data.is_available !== false && act.data.ag.is_available !== false ? act.data.ag.fresh?.inchdia : null)}
                      </td>
                    </React.Fragment>
                  ))}
                </tr>

                {/* 2.2 AG Revision */}
                <tr className="row-ag-rev" style={{ background: '#FFFFFF' }}>
                  <td className="cell-rev-label" style={{ ...tdStyle(), fontWeight: 700, color: '#000000', borderRight: '2px solid #1F4E79' }}>
                    Revision
                  </td>

                  {activityList.map((act) => (
                    <React.Fragment key={act.key + '_ag_rev'}>
                      <td style={tdStyle()}>
                        {formatTableNumber(act.data.is_available !== false && act.data.ag.is_available !== false ? act.data.ag.revision?.iso_count : null)}
                      </td>
                      <td style={{ ...tdStyle(), fontWeight: 600, borderRight: '1.5px solid #1F4E79' }}>
                        {formatTableNumber(act.data.is_available !== false && act.data.ag.is_available !== false ? act.data.ag.revision?.inchdia : null)}
                      </td>
                    </React.Fragment>
                  ))}
                </tr>

                {/* 2.3 AG-Total Summary Row (Excel Green #E2EFDA) with + / − control */}
                <tr className="row-ag-total" style={{ background: '#E2EFDA', fontWeight: 800, color: '#000000' }}>
                  <td
                    colSpan={2}
                    onClick={() => setIsAgExpanded(prev => !prev)}
                    style={{
                      ...tdStyle(),
                      cursor: 'pointer',
                      textAlign: 'left',
                      paddingLeft: '12px',
                      fontWeight: 800,
                      fontSize: '12.5px',
                      color: '#000000',
                      background: '#E2EFDA',
                      borderRight: '1.5px solid #334155'
                    }}
                    title="Click to collapse AG details"
                  >
                    <div style={{ display: 'flex', alignItems: 'center' }}>
                      <PlusMinusControl isExpanded={true} theme={theme} />
                      <span>AG-Total</span>
                    </div>
                  </td>

                  <td style={{ ...tdStyle(), fontWeight: 800, color: '#000000', background: '#E2EFDA', borderRight: '2px solid #1F4E79' }}>
                    Total
                  </td>

                  {activityList.map((act) => {
                    const isActAvail = act.data.is_available !== false && act.data.ag.is_available !== false;
                    const totalIso = isActAvail ? (act.data.ag.fresh?.iso_count || 0) + (act.data.ag.revision?.iso_count || 0) : null;
                    const totalInch = isActAvail ? (act.data.ag.fresh?.inchdia || 0) + (act.data.ag.revision?.inchdia || 0) : null;
                    return (
                      <React.Fragment key={act.key + '_ag_tot'}>
                        <td style={{ ...tdStyle(), fontWeight: 800, color: '#000000', background: '#E2EFDA' }}>
                          {formatTableNumber(totalIso)}
                        </td>
                        <td style={{ ...tdStyle(), fontWeight: 800, color: '#000000', background: '#E2EFDA', borderRight: '1.5px solid #1F4E79' }}>
                          {formatTableNumber(totalInch)}
                        </td>
                      </React.Fragment>
                    );
                  })}
                </tr>
              </>
            ) : (
              /* 2. AG Collapsed Row */
              <tr className="row-ag-total" style={{ background: '#E2EFDA', fontWeight: 800, color: '#000000' }}>
                <td
                  onClick={() => setIsAgExpanded(prev => !prev)}
                  style={{
                    ...tdStyle(),
                    cursor: 'pointer',
                    textAlign: 'left',
                    paddingLeft: '10px',
                    fontWeight: 800,
                    fontSize: '12.5px',
                    color: '#000000',
                    background: '#E2EFDA',
                    borderRight: '1.5px solid #334155'
                  }}
                  title="Click to expand AG details"
                >
                  <div style={{ display: 'flex', alignItems: 'center' }}>
                    <PlusMinusControl isExpanded={false} theme={theme} />
                    <span>AG</span>
                  </div>
                </td>

                <td style={{ ...tdStyle(), fontWeight: 800, color: '#000000', background: '#E2EFDA', borderRight: '1.5px solid #334155' }}>
                  {displayAgScope !== null && displayAgScope !== undefined ? formatTableNumber(displayAgScope) : '-'}
                </td>

                <td style={{ ...tdStyle(), fontWeight: 800, color: '#000000', background: '#E2EFDA', borderRight: '2px solid #1F4E79' }}>
                  AG-Total
                </td>

                {activityList.map((act) => {
                  const isActAvail = act.data.is_available !== false && act.data.ag.is_available !== false;
                  const totalIso = isActAvail ? (act.data.ag.fresh?.iso_count || 0) + (act.data.ag.revision?.iso_count || 0) : null;
                  const totalInch = isActAvail ? (act.data.ag.fresh?.inchdia || 0) + (act.data.ag.revision?.inchdia || 0) : null;
                  return (
                    <React.Fragment key={act.key + '_ag_tot_c'}>
                      <td style={{ ...tdStyle(), fontWeight: 800, color: '#000000', background: '#E2EFDA' }}>
                        {formatTableNumber(totalIso)}
                      </td>
                      <td style={{ ...tdStyle(), fontWeight: 800, color: '#000000', background: '#E2EFDA', borderRight: '1.5px solid #1F4E79' }}>
                        {formatTableNumber(totalInch)}
                      </td>
                    </React.Fragment>
                  );
                })}
              </tr>
            )}

            {/* ==================== 3. AG + UG TOTAL SECTION ==================== */}
            {isAgUgTotalExpanded ? (
              <>
                {/* 3.1 Combined Fresh */}
                <tr className="row-comb-fresh" style={{ background: '#FFFFFF' }}>
                  <td
                    rowSpan={2}
                    style={{
                      ...tdStyle(),
                      fontWeight: 800,
                      color: '#000000',
                      background: '#FFFFFF',
                      borderRight: '1.5px solid #334155'
                    }}
                  >
                    UG + AG
                  </td>

                  <td
                    rowSpan={2}
                    style={{
                      ...tdStyle(),
                      fontWeight: 800,
                      color: '#000000',
                      background: '#FFFFFF',
                      borderRight: '1.5px solid #334155',
                      fontSize: '13.5px'
                    }}
                  >
                    {isScopePersisted ? formatTableNumber(displayTotalScope) : '-'}
                  </td>

                  <td style={{ ...tdStyle(), fontWeight: 700, color: '#000000', borderRight: '2px solid #1F4E79' }}>
                    Fresh
                  </td>

                  {activityList.map((act) => {
                    const isActAvail = act.data.is_available !== false;
                    const combFreshIso = isActAvail ? (act.data.ug.fresh?.iso_count || 0) + (act.data.ag.fresh?.iso_count || 0) : null;
                    const combFreshInch = isActAvail ? (act.data.ug.fresh?.inchdia || 0) + (act.data.ag.fresh?.inchdia || 0) : null;
                    return (
                      <React.Fragment key={act.key + '_comb_fresh'}>
                        <td style={tdStyle()}>
                          {formatTableNumber(combFreshIso)}
                        </td>
                        <td style={{ ...tdStyle(), fontWeight: 600, borderRight: '1.5px solid #1F4E79' }}>
                          {formatTableNumber(combFreshInch)}
                        </td>
                      </React.Fragment>
                    );
                  })}
                </tr>

                {/* 3.2 Combined Revision */}
                <tr className="row-comb-rev" style={{ background: '#FFFFFF' }}>
                  <td style={{ ...tdStyle(), fontWeight: 700, color: '#000000', borderRight: '2px solid #1F4E79' }}>
                    Revision
                  </td>

                  {activityList.map((act) => {
                    const isActAvail = act.data.is_available !== false;
                    const combRevIso = isActAvail ? (act.data.ug.revision?.iso_count || 0) + (act.data.ag.revision?.iso_count || 0) : null;
                    const combRevInch = isActAvail ? (act.data.ug.revision?.inchdia || 0) + (act.data.ag.revision?.inchdia || 0) : null;
                    return (
                      <React.Fragment key={act.key + '_comb_rev'}>
                        <td style={tdStyle()}>
                          {formatTableNumber(combRevIso)}
                        </td>
                        <td style={{ ...tdStyle(), fontWeight: 600, borderRight: '1.5px solid #1F4E79' }}>
                          {formatTableNumber(combRevInch)}
                        </td>
                      </React.Fragment>
                    );
                  })}
                </tr>

                {/* 3.3 AG + UG Total Summary Row (Light Blue #DDEBF7) with + / − control */}
                <tr className="row-ag-ug-total row-total-scope" style={{ background: '#DDEBF7', fontWeight: 800, color: '#000000' }}>
                  <td
                    colSpan={2}
                    onClick={() => setIsAgUgTotalExpanded(prev => !prev)}
                    style={{
                      ...tdStyle(),
                      cursor: 'pointer',
                      textAlign: 'left',
                      paddingLeft: '12px',
                      fontWeight: 800,
                      fontSize: '12.5px',
                      color: '#000000',
                      background: '#DDEBF7',
                      borderRight: '1.5px solid #334155'
                    }}
                    title="Click to collapse AG + UG Total details"
                  >
                    <div style={{ display: 'flex', alignItems: 'center' }}>
                      <PlusMinusControl isExpanded={true} theme={theme} />
                      <span>AG + UG Total</span>
                    </div>
                  </td>

                  <td style={{ ...tdStyle(), fontWeight: 800, color: '#000000', background: '#DDEBF7', borderRight: '2px solid #1F4E79' }}>
                    Total Scope
                  </td>

                  {activityList.map((act) => {
                    const isActAvail = act.data.is_available !== false;
                    const combinedIso = isActAvail ? (act.data.ug.fresh?.iso_count || 0) +
                      (act.data.ug.revision?.iso_count || 0) +
                      (act.data.ag.fresh?.iso_count || 0) +
                      (act.data.ag.revision?.iso_count || 0) : null;

                    const combinedInch = isActAvail ? (act.data.ug.fresh?.inchdia || 0) +
                      (act.data.ug.revision?.inchdia || 0) +
                      (act.data.ag.fresh?.inchdia || 0) +
                      (act.data.ag.revision?.inchdia || 0) : null;

                    return (
                      <React.Fragment key={act.key + '_ag_ug_tot'}>
                        <td style={{ ...tdStyle(), fontWeight: 800, color: '#000000', background: '#DDEBF7' }}>
                          {formatTableNumber(combinedIso)}
                        </td>
                        <td style={{ ...tdStyle(), fontWeight: 800, color: '#000000', background: '#DDEBF7', borderRight: '1.5px solid #1F4E79' }}>
                          {formatTableNumber(combinedInch)}
                        </td>
                      </React.Fragment>
                    );
                  })}
                </tr>
              </>
            ) : (
              /* 3. AG + UG Total Collapsed Row */
              <tr className="row-ag-ug-total row-total-scope" style={{ background: '#DDEBF7', fontWeight: 800, color: '#000000' }}>
                <td
                  onClick={() => setIsAgUgTotalExpanded(prev => !prev)}
                  style={{
                    ...tdStyle(),
                    cursor: 'pointer',
                    textAlign: 'left',
                    paddingLeft: '10px',
                    fontWeight: 800,
                    fontSize: '12.5px',
                    color: '#000000',
                    background: '#DDEBF7',
                    borderRight: '1.5px solid #334155'
                  }}
                  title="Click to expand AG + UG Total details"
                >
                  <div style={{ display: 'flex', alignItems: 'center' }}>
                    <PlusMinusControl isExpanded={false} theme={theme} />
                    <span>AG + UG Total</span>
                  </div>
                </td>

                <td style={{ ...tdStyle(), fontWeight: 800, color: '#000000', background: '#DDEBF7', borderRight: '1.5px solid #334155' }}>
                  {isScopePersisted ? formatTableNumber(displayTotalScope) : '-'}
                </td>

                <td style={{ ...tdStyle(), fontWeight: 800, color: '#000000', background: '#DDEBF7', borderRight: '2px solid #1F4E79' }}>
                  Total Scope
                </td>

                {activityList.map((act) => {
                  const isActAvail = act.data.is_available !== false;
                  const combinedIso = isActAvail ? (act.data.ug.fresh?.iso_count || 0) +
                    (act.data.ug.revision?.iso_count || 0) +
                    (act.data.ag.fresh?.iso_count || 0) +
                    (act.data.ag.revision?.iso_count || 0) : null;

                  const combinedInch = isActAvail ? (act.data.ug.fresh?.inchdia || 0) +
                    (act.data.ug.revision?.inchdia || 0) +
                    (act.data.ag.fresh?.inchdia || 0) +
                    (act.data.ag.revision?.inchdia || 0) : null;

                  return (
                    <React.Fragment key={act.key + '_ag_ug_tot_c'}>
                      <td style={{ ...tdStyle(), fontWeight: 800, color: '#000000', background: '#DDEBF7' }}>
                        {formatTableNumber(combinedIso)}
                      </td>
                      <td style={{ ...tdStyle(), fontWeight: 800, color: '#000000', background: '#DDEBF7', borderRight: '1.5px solid #1F4E79' }}>
                        {formatTableNumber(combinedInch)}
                      </td>
                    </React.Fragment>
                  );
                })}
              </tr>
            )}

            {/* ==================== 4. UG + AG ACTIVITY WISE PROGRESS % COMPLETED ==================== */}
            <tr className="row-prog row-expander-hover" style={{ background: '#FFFFCC', backgroundColor: '#FFFFCC', fontWeight: 800, color: '#000000', borderTop: '1.5px solid #334155' }}>
              <td
                colSpan={4}
                onClick={() => setIsProgressExpanded(prev => !prev)}
                className="cell-prog-title"
                style={{
                  ...tdStyle(),
                  cursor: 'pointer',
                  userSelect: 'none',
                  fontWeight: 800,
                  fontSize: '12.5px',
                  color: '#000000',
                  background: '#FFFFCC',
                  backgroundColor: '#FFFFCC',
                  textAlign: 'left',
                  paddingLeft: '14px',
                  borderRight: '2px solid #1F4E79'
                }}
                title={isProgressExpanded ? 'Click to collapse Progress % details' : 'Click to expand Progress % details'}
              >
                <div style={{ display: 'flex', alignItems: 'center' }}>
                  <PlusMinusControl isExpanded={isProgressExpanded} theme={theme} />
                  <span>UG + AG Activity wise Progress % Completed</span>
                </div>
              </td>

              {activityList.map((act) => {
                const isActAvail = act.data.is_available !== false;
                const combinedIso = isActAvail ? (act.data.ug.fresh?.iso_count || 0) +
                  (act.data.ug.revision?.iso_count || 0) +
                  (act.data.ag.fresh?.iso_count || 0) +
                  (act.data.ag.revision?.iso_count || 0) : null;

                const combinedInch = isActAvail ? (act.data.ug.fresh?.inchdia || 0) +
                  (act.data.ug.revision?.inchdia || 0) +
                  (act.data.ag.fresh?.inchdia || 0) +
                  (act.data.ag.revision?.inchdia || 0) : null;

                const isoPctStr = calcIsoProgressPct(combinedIso, isActAvail);
                const inchPctStr = calcProgressPct(combinedInch, isActAvail);

                return (
                  <React.Fragment key={act.key + '_prog_row'}>
                    <td
                      style={{
                        ...tdStyle(),
                        fontWeight: 800,
                        fontSize: '13px',
                        color: '#000000',
                        background: '#FFFFCC',
                        backgroundColor: '#FFFFCC',
                        borderRight: '1px solid #334155'
                      }}
                    >
                      {isoPctStr}
                    </td>
                    <td
                      style={{
                        ...tdStyle(),
                        fontWeight: 800,
                        fontSize: '13px',
                        color: '#000000',
                        background: '#FFFFCC',
                        backgroundColor: '#FFFFCC',
                        borderRight: '1.5px solid #1F4E79'
                      }}
                    >
                      {inchPctStr}
                    </td>
                  </React.Fragment>
                );
              })}
            </tr>

            {/* Expanded UG and AG Activity Progress Details */}
            {isProgressExpanded && (
              <>
                {/* 4.1 UG Activity Progress % */}
                <tr className="row-prog-child" style={{ background: '#F0FDF4', fontWeight: 700, color: '#047857' }}>
                  <td
                    colSpan={4}
                    style={{
                      ...tdStyle(),
                      fontWeight: 700,
                      fontSize: '12.5px',
                      color: '#047857',
                      textAlign: 'left',
                      paddingLeft: '34px',
                      borderRight: '2px solid #005691',
                      background: '#F0FDF4'
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#10B981', display: 'inline-block' }} />
                      UG Activity Progress %
                    </span>
                  </td>

                  {activityList.map((act) => {
                    const isActAvail = act.data.is_available !== false && act.data.ug.is_available !== false;
                    const ugIso = isActAvail ? (act.data.ug.fresh?.iso_count || 0) + (act.data.ug.revision?.iso_count || 0) : null;
                    const ugInch = isActAvail ? (act.data.ug.fresh?.inchdia || 0) + (act.data.ug.revision?.inchdia || 0) : null;

                    const isoPctStr = calcUgIsoProgressPct(ugIso, isActAvail, act.data.raw, act.data.ug);
                    const inchPctStr = calcUgInchProgressPct(ugInch, isActAvail, act.data.raw, act.data.ug);

                    return (
                      <React.Fragment key={act.key + '_ug_prog_row'}>
                        <td style={{ ...tdStyle(), fontWeight: 700, fontSize: '13px', color: isActAvail ? '#047857' : '#94A3B8', background: '#F0FDF4', borderRight: '1px solid #CBD5E1' }}>
                          {isoPctStr}
                        </td>
                        <td style={{ ...tdStyle(), fontWeight: 700, fontSize: '13px', color: isActAvail && displayUgScope ? '#047857' : '#94A3B8', background: '#F0FDF4', borderRight: '1.5px solid #94A3B8' }}>
                          {inchPctStr}
                        </td>
                      </React.Fragment>
                    );
                  })}
                </tr>

                {/* 4.2 AG Activity Progress % */}
                <tr className="row-prog-child" style={{ background: '#F0F9FF', fontWeight: 700, color: '#0284C7' }}>
                  <td
                    colSpan={4}
                    style={{
                      ...tdStyle(),
                      fontWeight: 700,
                      fontSize: '12.5px',
                      color: '#0284C7',
                      textAlign: 'left',
                      paddingLeft: '34px',
                      borderRight: '2px solid #005691',
                      background: '#F0F9FF'
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#0284C7', display: 'inline-block' }} />
                      AG Activity Progress %
                    </span>
                  </td>

                  {activityList.map((act) => {
                    const isActAvail = act.data.is_available !== false && act.data.ag.is_available !== false;
                    const agIso = isActAvail ? (act.data.ag.fresh?.iso_count || 0) + (act.data.ag.revision?.iso_count || 0) : null;
                    const agInch = isActAvail ? (act.data.ag.fresh?.inchdia || 0) + (act.data.ag.revision?.inchdia || 0) : null;

                    const isoPctStr = calcAgIsoProgressPct(agIso, isActAvail, act.data.raw, act.data.ag);
                    const inchPctStr = calcAgInchProgressPct(agInch, isActAvail, act.data.raw, act.data.ag);

                    return (
                      <React.Fragment key={act.key + '_ag_prog_row'}>
                        <td style={{ ...tdStyle(), fontWeight: 700, fontSize: '13px', color: isActAvail ? '#0284C7' : '#94A3B8', background: '#F0F9FF', borderRight: '1px solid #CBD5E1' }}>
                          {isoPctStr}
                        </td>
                        <td style={{ ...tdStyle(), fontWeight: 700, fontSize: '13px', color: isActAvail && displayAgScope ? '#0284C7' : '#94A3B8', background: '#F0F9FF', borderRight: '1.5px solid #94A3B8' }}>
                          {inchPctStr}
                        </td>
                      </React.Fragment>
                    );
                  })}
                </tr>
              </>
            )}

            {/* ==================== 5. UG + AG VOID, DELETED (Rev-0,1,2...) ==================== */}
            <tr className="row-void row-expander-hover" style={{ background: '#DDEBF7', fontWeight: 700, color: '#000000', borderTop: '1px solid #334155' }}>
              <td
                colSpan={4}
                onClick={() => setIsVoidExpanded(prev => !prev)}
                className="cell-void-title"
                style={{
                  ...tdStyle(),
                  cursor: 'pointer',
                  userSelect: 'none',
                  fontWeight: 700,
                  fontSize: '12.5px',
                  color: '#000000',
                  background: '#DDEBF7',
                  textAlign: 'left',
                  paddingLeft: '14px',
                  borderRight: '2px solid #1F4E79'
                }}
                title={isVoidExpanded ? 'Click to collapse Void details' : 'Click to expand Void details'}
              >
                <div style={{ display: 'flex', alignItems: 'center' }}>
                  <PlusMinusControl isExpanded={isVoidExpanded} theme={theme} />
                  <span>UG + AG Void, Deleted (Rev-0,1,2...)</span>
                </div>
              </td>

              {activityList.map((act) => {
                const isActAvail = act.data.is_available !== false;
                const voidIso = isActAvail ? (act.data.ug.void_deleted?.iso_count || 0) + (act.data.ag.void_deleted?.iso_count || 0) : null;
                const voidInch = isActAvail ? (act.data.ug.void_deleted?.inchdia || 0) + (act.data.ag.void_deleted?.inchdia || 0) : null;

                return (
                  <React.Fragment key={act.key + '_void'}>
                    <td style={{ ...tdStyle(), fontWeight: 700, color: '#000000', background: '#DDEBF7' }}>
                      {formatTableNumber(voidIso)}
                    </td>
                    <td style={{ ...tdStyle(), fontWeight: 700, color: '#000000', background: '#DDEBF7', borderRight: '1.5px solid #1F4E79' }}>
                      {formatTableNumber(voidInch)}
                    </td>
                  </React.Fragment>
                );
              })}
            </tr>

            {/* Expanded Void Breakdown Rows */}
            {isVoidExpanded && (
              <>
                {/* 5.1 UG Void */}
                <tr className="row-void-child" style={{ background: '#ECFDF5', fontWeight: 600, color: '#047857' }}>
                  <td
                    colSpan={4}
                    style={{
                      ...tdStyle(),
                      fontWeight: 700,
                      fontSize: '12.5px',
                      color: '#047857',
                      textAlign: 'left',
                      paddingLeft: '34px',
                      borderRight: '2px solid #005691',
                      background: '#ECFDF5'
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#10B981', display: 'inline-block' }} />
                      UG Void
                    </span>
                  </td>

                  {activityList.map((act) => {
                    const isActAvail = act.data.is_available !== false && act.data.ug.is_available !== false;
                    return (
                      <React.Fragment key={act.key + '_ug_void_row'}>
                        <td style={{ ...tdStyle(), fontWeight: 600, color: '#047857', background: '#ECFDF5' }}>
                          {formatTableNumber(isActAvail ? act.data.ug.void_deleted?.iso_count : null)}
                        </td>
                        <td style={{ ...tdStyle(), fontWeight: 600, color: '#047857', background: '#ECFDF5', borderRight: '1.5px solid #94A3B8' }}>
                          {formatTableNumber(isActAvail ? act.data.ug.void_deleted?.inchdia : null)}
                        </td>
                      </React.Fragment>
                    );
                  })}
                </tr>

                {/* 5.2 AG Void */}
                <tr className="row-void-child" style={{ background: '#F0F9FF', fontWeight: 600, color: '#0284C7' }}>
                  <td
                    colSpan={4}
                    style={{
                      ...tdStyle(),
                      fontWeight: 700,
                      fontSize: '12.5px',
                      color: '#0284C7',
                      textAlign: 'left',
                      paddingLeft: '34px',
                      borderRight: '2px solid #005691',
                      background: '#F0F9FF'
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#0284C7', display: 'inline-block' }} />
                      AG Void
                    </span>
                  </td>

                  {activityList.map((act) => {
                    const isActAvail = act.data.is_available !== false && act.data.ag.is_available !== false;
                    return (
                      <React.Fragment key={act.key + '_ag_void_row'}>
                        <td style={{ ...tdStyle(), fontWeight: 600, color: '#0284C7', background: '#F0F9FF' }}>
                          {formatTableNumber(isActAvail ? act.data.ag.void_deleted?.iso_count : null)}
                        </td>
                        <td style={{ ...tdStyle(), fontWeight: 600, color: '#0284C7', background: '#F0F9FF', borderRight: '1.5px solid #94A3B8' }}>
                          {formatTableNumber(isActAvail ? act.data.ag.void_deleted?.inchdia : null)}
                        </td>
                      </React.Fragment>
                    );
                  })}
                </tr>

                {/* 5.3 Total Void */}
                <tr className="row-void-child" style={{ background: '#E0F4FF', fontWeight: 800, color: '#075985' }}>
                  <td
                    colSpan={4}
                    style={{
                      ...tdStyle(),
                      fontWeight: 800,
                      fontSize: '12.5px',
                      color: '#075985',
                      textAlign: 'left',
                      paddingLeft: '34px',
                      borderRight: '2px solid #005691',
                      background: '#E0F4FF'
                    }}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#0284C7', display: 'inline-block' }} />
                      Total Void
                    </span>
                  </td>

                  {activityList.map((act) => {
                    const isActAvail = act.data.is_available !== false;
                    const voidIso = isActAvail ? (act.data.ug.void_deleted?.iso_count || 0) + (act.data.ag.void_deleted?.iso_count || 0) : null;
                    const voidInch = isActAvail ? (act.data.ug.void_deleted?.inchdia || 0) + (act.data.ag.void_deleted?.inchdia || 0) : null;
                    return (
                      <React.Fragment key={act.key + '_tot_void_row'}>
                        <td style={{ ...tdStyle(), fontWeight: 800, color: '#0369A1', background: '#E0F4FF' }}>
                          {formatTableNumber(voidIso)}
                        </td>
                        <td style={{ ...tdStyle(), fontWeight: 800, color: '#0369A1', background: '#E0F4FF', borderRight: '1.5px solid #94A3B8' }}>
                          {formatTableNumber(voidInch)}
                        </td>
                      </React.Fragment>
                    );
                  })}
                </tr>
              </>
            )}

            {/* ==================== 6. UG + AG FRESH & REVISION & VOID ==================== */}
            <tr className="row-grand-total row-expander-hover" style={{ background: '#FFC000', backgroundColor: '#FFC000', fontWeight: 900, color: '#000000', borderTop: '2px solid #D97706' }}>
              <td
                colSpan={4}
                onClick={() => setIsGrandTotalExpanded(prev => !prev)}
                className="cell-grand-title"
                style={{
                  ...tdStyle(),
                  cursor: 'pointer',
                  userSelect: 'none',
                  fontWeight: 900,
                  fontSize: '13.5px',
                  color: '#000000',
                  background: '#FFC000',
                  backgroundColor: '#FFC000',
                  textAlign: 'left',
                  paddingLeft: '14px',
                  borderRight: '2px solid #005691'
                }}
                title={isGrandTotalExpanded ? 'Click to collapse Fresh, Revision & Void breakdown' : 'Click to expand Fresh, Revision & Void breakdown'}
              >
                <div style={{ display: 'flex', alignItems: 'center' }}>
                  <PlusMinusControl isExpanded={isGrandTotalExpanded} theme={theme} />
                  <span>UG + AG Fresh & Revision & Void</span>
                </div>
              </td>

              {activityList.map((act) => {
                const isActAvail = act.data.is_available !== false;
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
                  <React.Fragment key={act.key + '_grand_total'}>
                    <td style={{ ...tdStyle(), fontWeight: 900, color: '#000000', background: '#FFC000', backgroundColor: '#FFC000', fontSize: '13.5px' }}>
                      {formatTableNumber(grandIso)}
                    </td>
                    <td style={{ ...tdStyle(), fontWeight: 900, color: '#000000', background: '#FFC000', backgroundColor: '#FFC000', fontSize: '13.5px', borderRight: '1.5px solid #94A3B8' }}>
                      {formatTableNumber(grandInch)}
                    </td>
                  </React.Fragment>
                );
              })}
            </tr>

            {/* Expanded Detailed Breakdown for UG, AG, and Combined */}
            {isGrandTotalExpanded && (
              <>
                {/* UG Breakdown */}
                <tr className="row-grand-total-child" style={{ background: '#ECFDF5', fontWeight: 600, color: '#047857' }}>
                  <td colSpan={4} style={{ ...tdStyle(), fontWeight: 600, fontSize: '12.5px', color: '#047857', textAlign: 'left', paddingLeft: '34px', borderRight: '2px solid #005691', background: '#ECFDF5' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#10B981', display: 'inline-block' }} />
                      UG - Fresh
                    </span>
                  </td>
                  {activityList.map((act) => (
                    <React.Fragment key={act.key + '_gt_ug_fresh'}>
                      <td style={{ ...tdStyle(), fontWeight: 600, color: '#047857', background: '#ECFDF5' }}>
                        {formatTableNumber(act.data.is_available !== false && act.data.ug.is_available !== false ? act.data.ug.fresh?.iso_count : null)}
                      </td>
                      <td style={{ ...tdStyle(), fontWeight: 600, color: '#047857', background: '#ECFDF5', borderRight: '1.5px solid #94A3B8' }}>
                        {formatTableNumber(act.data.is_available !== false && act.data.ug.is_available !== false ? act.data.ug.fresh?.inchdia : null)}
                      </td>
                    </React.Fragment>
                  ))}
                </tr>

                <tr className="row-grand-total-child" style={{ background: '#ECFDF5', fontWeight: 600, color: '#047857' }}>
                  <td colSpan={4} style={{ ...tdStyle(), fontWeight: 600, fontSize: '12.5px', color: '#047857', textAlign: 'left', paddingLeft: '34px', borderRight: '2px solid #005691', background: '#ECFDF5' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#10B981', display: 'inline-block' }} />
                      UG - Revision
                    </span>
                  </td>
                  {activityList.map((act) => (
                    <React.Fragment key={act.key + '_gt_ug_rev'}>
                      <td style={{ ...tdStyle(), fontWeight: 600, color: '#047857', background: '#ECFDF5' }}>
                        {formatTableNumber(act.data.is_available !== false && act.data.ug.is_available !== false ? act.data.ug.revision?.iso_count : null)}
                      </td>
                      <td style={{ ...tdStyle(), fontWeight: 600, color: '#047857', background: '#ECFDF5', borderRight: '1.5px solid #94A3B8' }}>
                        {formatTableNumber(act.data.is_available !== false && act.data.ug.is_available !== false ? act.data.ug.revision?.inchdia : null)}
                      </td>
                    </React.Fragment>
                  ))}
                </tr>

                <tr className="row-grand-total-child" style={{ background: '#ECFDF5', fontWeight: 600, color: '#047857' }}>
                  <td colSpan={4} style={{ ...tdStyle(), fontWeight: 600, fontSize: '12.5px', color: '#047857', textAlign: 'left', paddingLeft: '34px', borderRight: '2px solid #005691', background: '#ECFDF5' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#10B981', display: 'inline-block' }} />
                      UG - Void
                    </span>
                  </td>
                  {activityList.map((act) => (
                    <React.Fragment key={act.key + '_gt_ug_void'}>
                      <td style={{ ...tdStyle(), fontWeight: 600, color: '#047857', background: '#ECFDF5' }}>
                        {formatTableNumber(act.data.is_available !== false && act.data.ug.is_available !== false ? act.data.ug.void_deleted?.iso_count : null)}
                      </td>
                      <td style={{ ...tdStyle(), fontWeight: 600, color: '#047857', background: '#ECFDF5', borderRight: '1.5px solid #94A3B8' }}>
                        {formatTableNumber(act.data.is_available !== false && act.data.ug.is_available !== false ? act.data.ug.void_deleted?.inchdia : null)}
                      </td>
                    </React.Fragment>
                  ))}
                </tr>

                <tr className="row-grand-total-child" style={{ background: '#D1FAE5', fontWeight: 800, color: '#065F46' }}>
                  <td colSpan={4} style={{ ...tdStyle(), fontWeight: 800, fontSize: '12.5px', color: '#065F46', textAlign: 'left', paddingLeft: '34px', borderRight: '2px solid #005691', background: '#D1FAE5' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#059669', display: 'inline-block' }} />
                      UG - Total (Fresh+Rev+Void)
                    </span>
                  </td>
                  {activityList.map((act) => {
                    const isActAvail = act.data.is_available !== false && act.data.ug.is_available !== false;
                    const ugTotIso = isActAvail ? (act.data.ug.fresh?.iso_count || 0) + (act.data.ug.revision?.iso_count || 0) + (act.data.ug.void_deleted?.iso_count || 0) : null;
                    const ugTotInch = isActAvail ? (act.data.ug.fresh?.inchdia || 0) + (act.data.ug.revision?.inchdia || 0) + (act.data.ug.void_deleted?.inchdia || 0) : null;
                    return (
                      <React.Fragment key={act.key + '_gt_ug_tot'}>
                        <td style={{ ...tdStyle(), fontWeight: 800, color: '#064E3B', background: '#D1FAE5' }}>
                          {formatTableNumber(ugTotIso)}
                        </td>
                        <td style={{ ...tdStyle(), fontWeight: 800, color: '#064E3B', background: '#D1FAE5', borderRight: '1.5px solid #94A3B8' }}>
                          {formatTableNumber(ugTotInch)}
                        </td>
                      </React.Fragment>
                    );
                  })}
                </tr>

                {/* AG Breakdown */}
                <tr className="row-grand-total-child" style={{ background: '#F0F9FF', fontWeight: 600, color: '#0284C7' }}>
                  <td colSpan={4} style={{ ...tdStyle(), fontWeight: 600, fontSize: '12.5px', color: '#0284C7', textAlign: 'left', paddingLeft: '34px', borderRight: '2px solid #005691', background: '#F0F9FF' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#0284C7', display: 'inline-block' }} />
                      AG - Fresh
                    </span>
                  </td>
                  {activityList.map((act) => (
                    <React.Fragment key={act.key + '_gt_ag_fresh'}>
                      <td style={{ ...tdStyle(), fontWeight: 600, color: '#0284C7', background: '#F0F9FF' }}>
                        {formatTableNumber(act.data.is_available !== false && act.data.ag.is_available !== false ? act.data.ag.fresh?.iso_count : null)}
                      </td>
                      <td style={{ ...tdStyle(), fontWeight: 600, color: '#0284C7', background: '#F0F9FF', borderRight: '1.5px solid #94A3B8' }}>
                        {formatTableNumber(act.data.is_available !== false && act.data.ag.is_available !== false ? act.data.ag.fresh?.inchdia : null)}
                      </td>
                    </React.Fragment>
                  ))}
                </tr>

                <tr className="row-grand-total-child" style={{ background: '#F0F9FF', fontWeight: 600, color: '#0284C7' }}>
                  <td colSpan={4} style={{ ...tdStyle(), fontWeight: 600, fontSize: '12.5px', color: '#0284C7', textAlign: 'left', paddingLeft: '34px', borderRight: '2px solid #005691', background: '#F0F9FF' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#0284C7', display: 'inline-block' }} />
                      AG - Revision
                    </span>
                  </td>
                  {activityList.map((act) => (
                    <React.Fragment key={act.key + '_gt_ag_rev'}>
                      <td style={{ ...tdStyle(), fontWeight: 600, color: '#0284C7', background: '#F0F9FF' }}>
                        {formatTableNumber(act.data.is_available !== false && act.data.ag.is_available !== false ? act.data.ag.revision?.iso_count : null)}
                      </td>
                      <td style={{ ...tdStyle(), fontWeight: 600, color: '#0284C7', background: '#F0F9FF', borderRight: '1.5px solid #94A3B8' }}>
                        {formatTableNumber(act.data.is_available !== false && act.data.ag.is_available !== false ? act.data.ag.revision?.inchdia : null)}
                      </td>
                    </React.Fragment>
                  ))}
                </tr>

                <tr className="row-grand-total-child" style={{ background: '#F0F9FF', fontWeight: 600, color: '#0284C7' }}>
                  <td colSpan={4} style={{ ...tdStyle(), fontWeight: 600, fontSize: '12.5px', color: '#0284C7', textAlign: 'left', paddingLeft: '34px', borderRight: '2px solid #005691', background: '#F0F9FF' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#0284C7', display: 'inline-block' }} />
                      AG - Void
                    </span>
                  </td>
                  {activityList.map((act) => (
                    <React.Fragment key={act.key + '_gt_ag_void'}>
                      <td style={{ ...tdStyle(), fontWeight: 600, color: '#0284C7', background: '#F0F9FF' }}>
                        {formatTableNumber(act.data.is_available !== false && act.data.ag.is_available !== false ? act.data.ag.void_deleted?.iso_count : null)}
                      </td>
                      <td style={{ ...tdStyle(), fontWeight: 600, color: '#0284C7', background: '#F0F9FF', borderRight: '1.5px solid #94A3B8' }}>
                        {formatTableNumber(act.data.is_available !== false && act.data.ag.is_available !== false ? act.data.ag.void_deleted?.inchdia : null)}
                      </td>
                    </React.Fragment>
                  ))}
                </tr>

                <tr className="row-grand-total-child" style={{ background: '#E0F2FE', fontWeight: 800, color: '#0369A1' }}>
                  <td colSpan={4} style={{ ...tdStyle(), fontWeight: 800, fontSize: '12.5px', color: '#0369A1', textAlign: 'left', paddingLeft: '34px', borderRight: '2px solid #005691', background: '#E0F2FE' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#0284C7', display: 'inline-block' }} />
                      AG - Total (Fresh+Rev+Void)
                    </span>
                  </td>
                  {activityList.map((act) => {
                    const isActAvail = act.data.is_available !== false && act.data.ag.is_available !== false;
                    const agTotIso = isActAvail ? (act.data.ag.fresh?.iso_count || 0) + (act.data.ag.revision?.iso_count || 0) + (act.data.ag.void_deleted?.iso_count || 0) : null;
                    const agTotInch = isActAvail ? (act.data.ag.fresh?.inchdia || 0) + (act.data.ag.revision?.inchdia || 0) + (act.data.ag.void_deleted?.inchdia || 0) : null;
                    return (
                      <React.Fragment key={act.key + '_gt_ag_tot'}>
                        <td style={{ ...tdStyle(), fontWeight: 800, color: '#075985', background: '#E0F2FE' }}>
                          {formatTableNumber(agTotIso)}
                        </td>
                        <td style={{ ...tdStyle(), fontWeight: 800, color: '#075985', background: '#E0F2FE', borderRight: '1.5px solid #94A3B8' }}>
                          {formatTableNumber(agTotInch)}
                        </td>
                      </React.Fragment>
                    );
                  })}
                </tr>

                {/* Combined Breakdown */}
                <tr className="row-grand-total-child" style={{ background: '#FEF9C3', fontWeight: 700, color: '#854D0E' }}>
                  <td colSpan={4} style={{ ...tdStyle(), fontWeight: 700, fontSize: '12.5px', color: '#854D0E', textAlign: 'left', paddingLeft: '34px', borderRight: '2px solid #005691', background: '#FEF9C3' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#EAB308', display: 'inline-block' }} />
                      Combined - Fresh
                    </span>
                  </td>
                  {activityList.map((act) => {
                    const isActAvail = act.data.is_available !== false;
                    const combFreshIso = isActAvail ? (act.data.ug.fresh?.iso_count || 0) + (act.data.ag.fresh?.iso_count || 0) : null;
                    const combFreshInch = isActAvail ? (act.data.ug.fresh?.inchdia || 0) + (act.data.ag.fresh?.inchdia || 0) : null;
                    return (
                      <React.Fragment key={act.key + '_gt_comb_fresh'}>
                        <td style={{ ...tdStyle(), fontWeight: 700, color: '#854D0E', background: '#FEF9C3' }}>
                          {formatTableNumber(combFreshIso)}
                        </td>
                        <td style={{ ...tdStyle(), fontWeight: 700, color: '#854D0E', background: '#FEF9C3', borderRight: '1.5px solid #94A3B8' }}>
                          {formatTableNumber(combFreshInch)}
                        </td>
                      </React.Fragment>
                    );
                  })}
                </tr>

                <tr className="row-grand-total-child" style={{ background: '#FEF9C3', fontWeight: 700, color: '#854D0E' }}>
                  <td colSpan={4} style={{ ...tdStyle(), fontWeight: 700, fontSize: '12.5px', color: '#854D0E', textAlign: 'left', paddingLeft: '34px', borderRight: '2px solid #005691', background: '#FEF9C3' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#EAB308', display: 'inline-block' }} />
                      Combined - Revision
                    </span>
                  </td>
                  {activityList.map((act) => {
                    const isActAvail = act.data.is_available !== false;
                    const combRevIso = isActAvail ? (act.data.ug.revision?.iso_count || 0) + (act.data.ag.revision?.iso_count || 0) : null;
                    const combRevInch = isActAvail ? (act.data.ug.revision?.inchdia || 0) + (act.data.ag.revision?.inchdia || 0) : null;
                    return (
                      <React.Fragment key={act.key + '_gt_comb_rev'}>
                        <td style={{ ...tdStyle(), fontWeight: 700, color: '#854D0E', background: '#FEF9C3' }}>
                          {formatTableNumber(combRevIso)}
                        </td>
                        <td style={{ ...tdStyle(), fontWeight: 700, color: '#854D0E', background: '#FEF9C3', borderRight: '1.5px solid #94A3B8' }}>
                          {formatTableNumber(combRevInch)}
                        </td>
                      </React.Fragment>
                    );
                  })}
                </tr>

                <tr className="row-grand-total-child" style={{ background: '#FEF9C3', fontWeight: 700, color: '#854D0E' }}>
                  <td colSpan={4} style={{ ...tdStyle(), fontWeight: 700, fontSize: '12.5px', color: '#854D0E', textAlign: 'left', paddingLeft: '34px', borderRight: '2px solid #005691', background: '#FEF9C3' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#EAB308', display: 'inline-block' }} />
                      Combined - Void
                    </span>
                  </td>
                  {activityList.map((act) => {
                    const isActAvail = act.data.is_available !== false;
                    const combVoidIso = isActAvail ? (act.data.ug.void_deleted?.iso_count || 0) + (act.data.ag.void_deleted?.iso_count || 0) : null;
                    const combVoidInch = isActAvail ? (act.data.ug.void_deleted?.inchdia || 0) + (act.data.ag.void_deleted?.inchdia || 0) : null;
                    return (
                      <React.Fragment key={act.key + '_gt_comb_void'}>
                        <td style={{ ...tdStyle(), fontWeight: 700, color: '#854D0E', background: '#FEF9C3' }}>
                          {formatTableNumber(combVoidIso)}
                        </td>
                        <td style={{ ...tdStyle(), fontWeight: 700, color: '#854D0E', background: '#FEF9C3', borderRight: '1.5px solid #94A3B8' }}>
                          {formatTableNumber(combVoidInch)}
                        </td>
                      </React.Fragment>
                    );
                  })}
                </tr>

                <tr className="row-grand-total-child" style={{ background: '#FDE68A', fontWeight: 900, color: '#78350F' }}>
                  <td colSpan={4} style={{ ...tdStyle(), fontWeight: 900, fontSize: '12.5px', color: '#78350F', textAlign: 'left', paddingLeft: '34px', borderRight: '2px solid #005691', background: '#FDE68A' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#D97706', display: 'inline-block' }} />
                      Combined - Overall Grand Total
                    </span>
                  </td>
                  {activityList.map((act) => {
                    const isActAvail = act.data.is_available !== false;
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
                      <React.Fragment key={act.key + '_gt_comb_tot'}>
                        <td style={{ ...tdStyle(), fontWeight: 900, color: '#78350F', background: '#FDE68A', fontSize: '13px' }}>
                          {formatTableNumber(grandIso)}
                        </td>
                        <td style={{ ...tdStyle(), fontWeight: 900, color: '#78350F', background: '#FDE68A', fontSize: '13px', borderRight: '1.5px solid #94A3B8' }}>
                          {formatTableNumber(grandInch)}
                        </td>
                      </React.Fragment>
                    );
                  })}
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


    </div>
  );
}

// Styling Helpers
function thStyle(custom = {}) {
  return {
    padding: '6px 5px',
    border: '1px solid #334155',
    verticalAlign: 'middle',
    fontSize: '12px',
    fontWeight: 700,
    color: '#000000',
    ...custom
  };
}

function tdStyle(custom = {}) {
  return {
    padding: '5px 5px',
    border: '1px solid #334155',
    verticalAlign: 'middle',
    fontSize: '12.5px',
    color: '#000000',
    fontWeight: 600,
    ...custom
  };
}
