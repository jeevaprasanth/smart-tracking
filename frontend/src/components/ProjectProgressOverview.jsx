import React, { useState } from 'react';
import {
  FileSpreadsheet,
  Tag,
  Zap,
  CheckCircle2,
  UploadCloud,
  Send,
  Edit2
} from 'lucide-react';
import EditScopeModal from './EditScopeModal.jsx';
import { formatIndianNumber, parseIndianNumber } from './CpscDashboardTable.jsx';
import { formatPercentage } from '../utils/formatters.js';

export { formatIndianNumber, parseIndianNumber };

export default function ProjectProgressOverview({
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
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Single source of truth scope resolution
  // Priority:
  // 1. Manual Scope Override (if saved by Admin)
  // 2. Excel Overall Scope (from Excel Main Sheet: AG + UG)
  // 3. Otherwise: null (display '-')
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

  const totalScopeNum = resolvedTotal !== null && resolvedTotal !== undefined && !isNaN(Number(resolvedTotal))
    ? Number(resolvedTotal)
    : null;

  // Extract activity values using authoritative existing backend results
  const getActivityData = (actKey, aliases = []) => {
    let act = activities?.[actKey];
    if (!act && aliases.length > 0) {
      for (const a of aliases) {
        if (activities?.[a]) { act = activities[a]; break; }
      }
    }
    if (!act || act.is_available === false) {
      return {
        isAvailable: false,
        inchdia: null,
        isoSheets: null,
        agInch: null,
        agIso: null,
        ugInch: null,
        ugIso: null,
        progressPct: null
      };
    }

    const agUgList = act.ag_ug_breakdown || [];
    const agItem = agUgList.find(x => String(x.ag_ug || '').toUpperCase() === 'AG');
    const ugItem = agUgList.find(x => String(x.ag_ug || '').toUpperCase() === 'UG');

    // Authoritative AG Breakdown (latest revision received: fresh + revision)
    const agInch = agItem
      ? (agItem.latest_revision_received?.inchdia ?? (Number(agItem.fresh?.inchdia || 0) + Number(agItem.revision?.inchdia || 0)))
      : 0;
    const agIso = agItem
      ? (agItem.latest_revision_received?.iso_count ?? (Number(agItem.fresh?.iso_count || 0) + Number(agItem.revision?.iso_count || 0)))
      : 0;

    // Authoritative UG Breakdown (latest revision received: fresh + revision)
    const ugInch = ugItem
      ? (ugItem.latest_revision_received?.inchdia ?? (Number(ugItem.fresh?.inchdia || 0) + Number(ugItem.revision?.inchdia || 0)))
      : 0;
    const ugIso = ugItem
      ? (ugItem.latest_revision_received?.iso_count ?? (Number(ugItem.fresh?.iso_count || 0) + Number(ugItem.revision?.iso_count || 0)))
      : 0;

    // Authoritative Total (AG + UG)
    const totalInch = act.latest_revision_received?.inchdia ?? (agInch + ugInch);
    const totalIso = act.latest_revision_received?.iso_count ?? (agIso + ugIso);

    // Progress % w.r.t Target Scope:
    // If Scope missing -> N/A
    // Otherwise -> min((totalInch / totalScopeNum) * 100, 100.0)
    let pct = null;
    if (totalScopeNum !== null && totalScopeNum > 0) {
      pct = Math.min((totalInch / totalScopeNum) * 100.0, 100.0);
    }

    return {
      isAvailable: true,
      inchdia: totalInch,
      isoSheets: totalIso,
      agInch,
      agIso,
      ugInch,
      ugIso,
      progressPct: pct
    };
  };

  // Six Activities Configuration matching Smart Tracking color identity
  const activityCards = [
    {
      key: 'rel',
      aliases: ['rel_received', 'engineering_received'],
      name: 'Engineering Received (REL)',
      shortName: 'REL RECEIVED',
      color: '#2563EB',
      gradient: 'linear-gradient(135deg, #2563EB 0%, #3B82F6 100%)',
      lightBg: '#EFF6FF',
      darkBg: 'rgba(37, 99, 235, 0.12)',
      borderLight: '#BFDBFE',
      borderDark: 'rgba(37, 99, 235, 0.35)',
      icon: <FileSpreadsheet size={18} />
    },
    {
      key: 'fmr',
      aliases: ['field_markup'],
      name: 'Field Markup (FMR)',
      shortName: 'FIELD MARKUP',
      color: '#EA580C',
      gradient: 'linear-gradient(135deg, #EA580C 0%, #F97316 100%)',
      lightBg: '#FFF7ED',
      darkBg: 'rgba(234, 88, 12, 0.12)',
      borderLight: '#FED7AA',
      borderDark: 'rgba(234, 88, 12, 0.35)',
      icon: <Tag size={18} />
    },
    {
      key: 'spoolgen_status',
      aliases: ['spoolgen', 'autospool', 'spooling'],
      name: 'Spooling / Spoolgen',
      shortName: 'SPOOLING',
      color: '#0891B2',
      gradient: 'linear-gradient(135deg, #0891B2 0%, #06B6D4 100%)',
      lightBg: '#ECFEFF',
      darkBg: 'rgba(8, 145, 178, 0.12)',
      borderLight: '#BAE6FD',
      borderDark: 'rgba(8, 145, 178, 0.35)',
      icon: <Zap size={18} />
    },
    {
      key: 'checking_status',
      aliases: ['checking'],
      name: 'Checking / QC Verified',
      shortName: 'CHECKING',
      color: '#7C3AED',
      gradient: 'linear-gradient(135deg, #6366F1 0%, #8B5CF6 100%)',
      lightBg: '#F5F3FF',
      darkBg: 'rgba(124, 58, 237, 0.12)',
      borderLight: '#DDD6FE',
      borderDark: 'rgba(124, 58, 237, 0.35)',
      icon: <CheckCircle2 size={18} />
    },
    {
      key: 'ealps_status',
      aliases: ['ealps'],
      name: 'eALPS Upload',
      shortName: 'eALPS',
      color: '#0284C7',
      gradient: 'linear-gradient(135deg, #0284C7 0%, #0EA5E9 100%)',
      lightBg: '#F0F9FF',
      darkBg: 'rgba(2, 132, 199, 0.12)',
      borderLight: '#BAE6FD',
      borderDark: 'rgba(2, 132, 199, 0.35)',
      icon: <UploadCloud size={18} />
    },
    {
      key: 'issued_status',
      aliases: ['issued'],
      name: 'Issued Status',
      shortName: 'ISSUED',
      color: '#DB2777',
      gradient: 'linear-gradient(135deg, #D946EF 0%, #EC4899 100%)',
      lightBg: '#FDF2F8',
      darkBg: 'rgba(219, 39, 119, 0.12)',
      borderLight: '#FBCFE8',
      borderDark: 'rgba(219, 39, 119, 0.35)',
      icon: <Send size={18} />
    }
  ];

  return (
    <div style={{ width: '100%', marginTop: '8px' }}>
      <style>{`
        .cpsc-activity-grid-4-2 {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 20px;
        }
        @media (max-width: 1280px) {
          .cpsc-activity-grid-4-2 {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }
        @media (max-width: 640px) {
          .cpsc-activity-grid-4-2 {
            grid-template-columns: 1fr;
          }
        }
        .cpsc-scope-grid-3 {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 16px;
        }
        @media (max-width: 768px) {
          .cpsc-scope-grid-3 {
            grid-template-columns: 1fr;
          }
        }
      `}</style>

      {/* ==================== 1. SCOPE SUMMARY & OVERVIEW HEADER ==================== */}
      <div
        style={{
          background: isDark ? '#0F172A' : '#FFFFFF',
          borderRadius: '16px',
          border: `1.5px solid ${isDark ? '#334155' : '#BAE6FD'}`,
          padding: '20px 24px',
          marginBottom: '24px',
          boxShadow: isDark
            ? '0 4px 20px rgba(0, 0, 0, 0.35)'
            : '0 4px 16px rgba(2, 132, 199, 0.08)'
        }}
      >
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '16px',
            borderBottom: `1px solid ${isDark ? '#1E293B' : '#E2E8F0'}`,
            paddingBottom: '16px',
            marginBottom: '16px'
          }}
        >
          <div>
            <div
              style={{
                fontSize: '17px',
                fontWeight: 800,
                color: isDark ? '#FFFFFF' : '#0F172A',
                letterSpacing: '-0.3px',
                display: 'flex',
                alignItems: 'center',
                gap: '8px'
              }}
            >
              <span>PROJECT PROGRESS OVERVIEW</span>
              {projectName && (
                <span
                  style={{
                    fontSize: '12.5px',
                    fontWeight: 700,
                    padding: '2px 9px',
                    borderRadius: '6px',
                    background: isDark ? 'rgba(56, 189, 248, 0.15)' : '#E0F2FE',
                    color: isDark ? '#38BDF8' : '#0284C7',
                    border: `1px solid ${isDark ? '#0284C7' : '#BAE6FD'}`
                  }}
                >
                  [ {projectName} ]
                </span>
              )}
            </div>
            <div
              style={{
                fontSize: '12.5px',
                color: isDark ? '#94A3B8' : '#64748B',
                marginTop: '2px'
              }}
            >
              Scope & Activity Completion Status
            </div>
          </div>

          {/* Top-Right: Edit Scope for authorized Admins */}
          {isAdmin && (
            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '7px',
                background: 'var(--gradient-primary)',
                color: '#FFFFFF',
                border: 'none',
                borderRadius: '8px',
                padding: '8px 16px',
                fontSize: '12.5px',
                fontWeight: 700,
                cursor: 'pointer',
                boxShadow: '0 3px 10px rgba(6, 182, 212, 0.35)',
                transition: 'all 0.18s ease'
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.transform = 'translateY(-1px)';
                e.currentTarget.style.boxShadow = '0 5px 14px rgba(6, 182, 212, 0.45)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.transform = 'translateY(0)';
                e.currentTarget.style.boxShadow = '0 3px 10px rgba(6, 182, 212, 0.35)';
              }}
            >
              <Edit2 size={14} />
              <span>Edit Scope</span>
            </button>
          )}
        </div>

        {/* Scope Summary Strip: AG Scope | UG Scope | Overall Scope */}
        <div className="cpsc-scope-grid-3">
          {/* AG Scope */}
          <div
            style={{
              background: isDark ? '#1E293B' : '#F0F9FF',
              border: `1.5px solid ${isDark ? '#334155' : '#BAE6FD'}`,
              borderRadius: '12px',
              padding: '14px 18px'
            }}
          >
            <div
              style={{
                fontSize: '11px',
                fontWeight: 700,
                color: isDark ? '#94A3B8' : '#0284C7',
                textTransform: 'uppercase',
                letterSpacing: '0.6px'
              }}
            >
              AG SCOPE
            </div>
            <div
              style={{
                fontSize: '22px',
                fontWeight: 800,
                color: isDark ? '#FFFFFF' : '#0F172A',
                marginTop: '4px',
                lineHeight: 1.2
              }}
            >
              {displayAgScope !== null ? formatIndianNumber(displayAgScope) : '-'}
              {displayAgScope !== null && (
                <span style={{ fontSize: '12px', fontWeight: 600, color: isDark ? '#94A3B8' : '#64748B', marginLeft: '6px' }}>
                  ID
                </span>
              )}
            </div>
            <div style={{ fontSize: '11px', color: isDark ? '#64748B' : '#94A3B8', marginTop: '2px' }}>
              Above Ground Scope
            </div>
          </div>

          {/* UG Scope */}
          <div
            style={{
              background: isDark ? '#1E293B' : '#F0F9FF',
              border: `1.5px solid ${isDark ? '#334155' : '#BAE6FD'}`,
              borderRadius: '12px',
              padding: '14px 18px'
            }}
          >
            <div
              style={{
                fontSize: '11px',
                fontWeight: 700,
                color: isDark ? '#94A3B8' : '#0284C7',
                textTransform: 'uppercase',
                letterSpacing: '0.6px'
              }}
            >
              UG SCOPE
            </div>
            <div
              style={{
                fontSize: '22px',
                fontWeight: 800,
                color: isDark ? '#FFFFFF' : '#0F172A',
                marginTop: '4px',
                lineHeight: 1.2
              }}
            >
              {displayUgScope !== null ? formatIndianNumber(displayUgScope) : '-'}
              {displayUgScope !== null && (
                <span style={{ fontSize: '12px', fontWeight: 600, color: isDark ? '#94A3B8' : '#64748B', marginLeft: '6px' }}>
                  ID
                </span>
              )}
            </div>
            <div style={{ fontSize: '11px', color: isDark ? '#64748B' : '#94A3B8', marginTop: '2px' }}>
              Under Ground Scope
            </div>
          </div>

          {/* OVERALL SCOPE */}
          <div
            style={{
              background: isDark ? '#1E293B' : '#F0FDF4',
              border: `1.5px solid ${isDark ? '#334155' : '#BBF7D0'}`,
              borderRadius: '12px',
              padding: '14px 18px'
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between'
              }}
            >
              <span
                style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  color: isDark ? '#34D399' : '#059669',
                  textTransform: 'uppercase',
                  letterSpacing: '0.6px'
                }}
              >
                OVERALL SCOPE
              </span>
              {hasManualOverride ? (
                <span
                  style={{
                    fontSize: '10px',
                    fontWeight: 700,
                    padding: '1px 6px',
                    borderRadius: '4px',
                    background: isDark ? 'rgba(245, 158, 11, 0.2)' : '#FEF3C7',
                    color: isDark ? '#FBBF24' : '#D97706',
                    border: `1px solid ${isDark ? '#B45309' : '#FDE68A'}`
                  }}
                >
                  Manual
                </span>
              ) : (excelTotalScope !== null && (
                <span
                  style={{
                    fontSize: '10px',
                    fontWeight: 700,
                    padding: '1px 6px',
                    borderRadius: '4px',
                    background: isDark ? 'rgba(6, 182, 212, 0.2)' : '#E0F2FE',
                    color: isDark ? '#38BDF8' : '#0284C7',
                    border: `1px solid ${isDark ? '#0284C7' : '#BAE6FD'}`
                  }}
                >
                  Excel
                </span>
              ))}
            </div>
            <div
              style={{
                fontSize: '22px',
                fontWeight: 800,
                color: isDark ? '#FFFFFF' : '#0F172A',
                marginTop: '4px',
                lineHeight: 1.2
              }}
            >
              {totalScopeNum !== null ? formatIndianNumber(totalScopeNum) : '-'}
              {totalScopeNum !== null && (
                <span style={{ fontSize: '12px', fontWeight: 600, color: isDark ? '#94A3B8' : '#64748B', marginLeft: '6px' }}>
                  ID
                </span>
              )}
            </div>
            <div style={{ fontSize: '11px', color: isDark ? '#64748B' : '#94A3B8', marginTop: '2px' }}>
              Effective AG + UG Target Scope
            </div>
          </div>
        </div>
      </div>

      {/* ==================== 2. SIX ACTIVITY PROGRESS CARDS (4 IN ROW 1, 2 IN ROW 2 ON DESKTOP) ==================== */}
      <div className="cpsc-activity-grid-4-2">
        {activityCards.map((card) => {
          const data = getActivityData(card.key, card.aliases);

          return (
            <div
              key={card.key}
              style={{
                background: isDark ? '#0F172A' : '#FFFFFF',
                borderRadius: '16px',
                border: `1.5px solid ${isDark ? card.borderDark : card.borderLight}`,
                padding: '20px',
                boxShadow: isDark
                  ? '0 4px 20px rgba(0, 0, 0, 0.40)'
                  : '0 4px 16px rgba(2, 132, 199, 0.08)',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                transition: 'all 0.2s ease',
                position: 'relative'
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.borderColor = card.color;
                e.currentTarget.style.boxShadow = isDark
                  ? `0 6px 24px ${card.color}33`
                  : `0 6px 20px ${card.color}22`;
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.borderColor = isDark ? card.borderDark : card.borderLight;
                e.currentTarget.style.boxShadow = isDark
                  ? '0 4px 20px rgba(0, 0, 0, 0.40)'
                  : '0 4px 16px rgba(2, 132, 199, 0.08)';
              }}
            >
              {/* Header: Activity Name + Progress % Badge */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: '16px'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div
                    style={{
                      width: '36px',
                      height: '36px',
                      borderRadius: '10px',
                      background: card.gradient,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      color: '#FFFFFF',
                      boxShadow: `0 3px 8px ${card.color}44`,
                      flexShrink: 0
                    }}
                  >
                    {card.icon}
                  </div>
                  <div>
                    <div
                      style={{
                        fontSize: '14px',
                        fontWeight: 800,
                        color: isDark ? '#F8FAFC' : '#0F172A',
                        letterSpacing: '-0.2px',
                        lineHeight: 1.2
                      }}
                    >
                      {card.shortName}
                    </div>
                    <div
                      style={{
                        fontSize: '11px',
                        color: isDark ? '#94A3B8' : '#64748B',
                        marginTop: '2px'
                      }}
                    >
                      {card.name}
                    </div>
                  </div>
                </div>

                {/* Progress % Badge */}
                <div
                  style={{
                    padding: '4px 10px',
                    borderRadius: '20px',
                    background: data.progressPct !== null
                      ? (isDark ? `${card.color}25` : card.lightBg)
                      : (isDark ? '#334155' : '#E2E8F0'),
                    border: `1px solid ${data.progressPct !== null ? card.color : (isDark ? '#475569' : '#CBD5E1')}`,
                    color: data.progressPct !== null ? card.color : (isDark ? '#94A3B8' : '#64748B'),
                    fontSize: '12px',
                    fontWeight: 800,
                    letterSpacing: '0.2px'
                  }}
                >
                  {data.progressPct !== null ? formatPercentage(data.progressPct, { decimals: 1 }) : 'N/A'}
                </div>
              </div>

              {/* Metrics Grid: 4 Metric Boxes */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, 1fr)',
                  gap: '10px',
                  marginBottom: '16px'
                }}
              >
                {/* Metric 1: InchDia */}
                <div
                  style={{
                    background: isDark ? '#1E293B' : '#F8FAFC',
                    border: `1px solid ${isDark ? '#334155' : '#E2E8F0'}`,
                    borderRadius: '10px',
                    padding: '10px 12px'
                  }}
                >
                  <div
                    style={{
                      fontSize: '10.5px',
                      fontWeight: 600,
                      color: isDark ? '#94A3B8' : '#64748B',
                      textTransform: 'uppercase',
                      letterSpacing: '0.4px'
                    }}
                  >
                    InchDia
                  </div>
                  <div
                    style={{
                      fontSize: '16px',
                      fontWeight: 800,
                      color: isDark ? '#FFFFFF' : '#0F172A',
                      marginTop: '2px'
                    }}
                  >
                    {data.isAvailable && data.inchdia !== null ? formatIndianNumber(data.inchdia) : '-'}
                  </div>
                </div>

                {/* Metric 2: No. of ISO Sheets */}
                <div
                  style={{
                    background: isDark ? '#1E293B' : '#F8FAFC',
                    border: `1px solid ${isDark ? '#334155' : '#E2E8F0'}`,
                    borderRadius: '10px',
                    padding: '10px 12px'
                  }}
                >
                  <div
                    style={{
                      fontSize: '10.5px',
                      fontWeight: 600,
                      color: isDark ? '#94A3B8' : '#64748B',
                      textTransform: 'uppercase',
                      letterSpacing: '0.4px'
                    }}
                  >
                    ISO Sheets
                  </div>
                  <div
                    style={{
                      fontSize: '16px',
                      fontWeight: 800,
                      color: isDark ? '#FFFFFF' : '#0F172A',
                      marginTop: '2px'
                    }}
                  >
                    {data.isAvailable && data.isoSheets !== null ? formatIndianNumber(data.isoSheets) : '-'}
                  </div>
                </div>

                {/* Metric 3: AG Breakdown */}
                <div
                  style={{
                    background: isDark ? '#1E293B' : '#F8FAFC',
                    border: `1px solid ${isDark ? '#334155' : '#E2E8F0'}`,
                    borderRadius: '10px',
                    padding: '10px 12px'
                  }}
                >
                  <div
                    style={{
                      fontSize: '10.5px',
                      fontWeight: 600,
                      color: isDark ? '#94A3B8' : '#64748B',
                      textTransform: 'uppercase',
                      letterSpacing: '0.4px'
                    }}
                  >
                    AG Breakdown
                  </div>
                  <div
                    style={{
                      fontSize: '15px',
                      fontWeight: 700,
                      color: isDark ? '#38BDF8' : '#0284C7',
                      marginTop: '2px'
                    }}
                  >
                    {data.isAvailable && data.agInch !== null ? formatIndianNumber(data.agInch) : '-'}
                    {data.isAvailable && data.agInch !== null && (
                      <span style={{ fontSize: '11px', fontWeight: 600, marginLeft: '3px', opacity: 0.85 }}>ID</span>
                    )}
                  </div>
                  {data.isAvailable && data.agIso !== null && data.agIso > 0 && (
                    <div style={{ fontSize: '10px', color: isDark ? '#64748B' : '#94A3B8', marginTop: '1px' }}>
                      {formatIndianNumber(data.agIso)} ISOs
                    </div>
                  )}
                </div>

                {/* Metric 4: UG Breakdown */}
                <div
                  style={{
                    background: isDark ? '#1E293B' : '#F8FAFC',
                    border: `1px solid ${isDark ? '#334155' : '#E2E8F0'}`,
                    borderRadius: '10px',
                    padding: '10px 12px'
                  }}
                >
                  <div
                    style={{
                      fontSize: '10.5px',
                      fontWeight: 600,
                      color: isDark ? '#94A3B8' : '#64748B',
                      textTransform: 'uppercase',
                      letterSpacing: '0.4px'
                    }}
                  >
                    UG Breakdown
                  </div>
                  <div
                    style={{
                      fontSize: '15px',
                      fontWeight: 700,
                      color: isDark ? '#38BDF8' : '#0284C7',
                      marginTop: '2px'
                    }}
                  >
                    {data.isAvailable && data.ugInch !== null ? formatIndianNumber(data.ugInch) : '-'}
                    {data.isAvailable && data.ugInch !== null && (
                      <span style={{ fontSize: '11px', fontWeight: 600, marginLeft: '3px', opacity: 0.85 }}>ID</span>
                    )}
                  </div>
                  {data.isAvailable && data.ugIso !== null && data.ugIso > 0 && (
                    <div style={{ fontSize: '10px', color: isDark ? '#64748B' : '#94A3B8', marginTop: '1px' }}>
                      {formatIndianNumber(data.ugIso)} ISOs
                    </div>
                  )}
                </div>
              </div>

              {/* Progress Bar & Sub-caption */}
              <div>
                <div
                  style={{
                    width: '100%',
                    height: '7px',
                    background: isDark ? '#334155' : '#E2E8F0',
                    borderRadius: '4px',
                    overflow: 'hidden',
                    marginBottom: '6px'
                  }}
                >
                  <div
                    style={{
                      width: data.progressPct !== null ? `${Math.min(data.progressPct, 100)}%` : '0%',
                      height: '100%',
                      background: card.gradient,
                      borderRadius: '4px',
                      transition: 'width 0.4s ease'
                    }}
                  />
                </div>
                <div
                  style={{
                    fontSize: '11px',
                    color: isDark ? '#94A3B8' : '#64748B',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center'
                  }}
                >
                  <span>
                    {data.progressPct !== null
                      ? `${formatPercentage(data.progressPct, { decimals: 1 })} of scope`
                      : 'Scope not defined (Progress N/A)'}
                  </span>
                  <span>
                    {totalScopeNum
                      ? `${formatIndianNumber(data.inchdia || 0)} / ${formatIndianNumber(totalScopeNum)} ID`
                      : `${formatIndianNumber(data.inchdia || 0)} ID`}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Edit Scope Modal */}
      <EditScopeModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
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
