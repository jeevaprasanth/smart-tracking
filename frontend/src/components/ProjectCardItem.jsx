import React from 'react';
import {
  RefreshCw, Trash2, Layers, CheckCircle2, AlertTriangle, AlertCircle,
  Loader2, ArrowRight, Users, Calendar, Clock, Info
} from 'lucide-react';
import { formatPercentage } from '../utils/formatters.js';

export default function ProjectCardItem({
  dashboard,
  statusInfo,
  cardIndex = 0,
  isRefreshing = false,
  isOpening = false,
  isAnyOpening = false,
  onOpen,
  onRefresh,
  onViewDetails,
  onDelete,
  isMonitoring = false,
  layout = 'default',
  currentUser = null
}) {
  // Compute status badge for Monitoring Center
  let badgeColor = '#059669';
  let badgeBg = 'rgba(16, 185, 129, 0.12)';
  let badgeBorder = 'rgba(16, 185, 129, 0.28)';
  let badgeText = 'Healthy';
  let BadgeIcon = CheckCircle2;

  if (statusInfo) {
    if (!statusInfo.folder_exists || !statusInfo.all_files_exist) {
      badgeColor = '#EF4444';
      badgeBg = 'rgba(239, 68, 68, 0.12)';
      badgeBorder = 'rgba(239, 68, 68, 0.32)';
      badgeText = 'Source Missing';
      BadgeIcon = AlertCircle;
    } else if (statusInfo.has_updates) {
      badgeColor = '#D97706';
      badgeBg = 'rgba(245, 158, 11, 0.14)';
      badgeBorder = 'rgba(245, 158, 11, 0.32)';
      badgeText = 'Update Detected';
      BadgeIcon = AlertTriangle;
    }
  }

  // Project Summary Metrics Calculation
  // 1. Users: COUNT(DISTINCT valid non-empty Allocated values) from Main Sheet
  // If column missing: '-' (never '0' if column does not exist).
  const displayUsers = (dashboard.users_count !== null && dashboard.users_count !== undefined)
    ? String(dashboard.users_count)
    : '-';

  // 2. Project Start Date: MIN(valid Spoolgen Date) formatted DD-MMM-YYYY
  const displayStartDate = dashboard.project_start_date || '-';

  // 3. Project End Date: MAX(valid Spoolgen Date) formatted DD-MMM-YYYY
  const displayEndDate = dashboard.project_end_date || '-';

  // Helper to parse DD-MMM-YYYY e.g. "05-Jan-2026"
  const parseDateParts = (dateStr) => {
    if (!dateStr || dateStr === '-' || typeof dateStr !== 'string') return null;
    const parts = dateStr.trim().split('-');
    if (parts.length !== 3) return null;
    const day = parseInt(parts[0], 10);
    const monthsMap = {
      jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
      jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11
    };
    const month = monthsMap[parts[1].toLowerCase()];
    const year = parseInt(parts[2], 10);
    if (isNaN(day) || month === undefined || isNaN(year)) return null;
    return { day, month, year };
  };

  // 3b. Total Months: Inclusive calendar months covered: (year(end) - year(start)) * 12 + (month(end) - month(start)) + 1
  let totalMonthsCount = dashboard.total_months;
  if (totalMonthsCount === null || totalMonthsCount === undefined) {
    const sParts = parseDateParts(displayStartDate);
    const eParts = parseDateParts(displayEndDate);
    if (sParts && eParts) {
      const m = (eParts.year - sParts.year) * 12 + (eParts.month - sParts.month) + 1;
      totalMonthsCount = m > 0 ? m : 1;
    }
  }

  const displayTotalMonths = (totalMonthsCount !== null && totalMonthsCount !== undefined && totalMonthsCount > 0)
    ? `${totalMonthsCount} ${totalMonthsCount === 1 ? 'Month' : 'Months'}`
    : (displayStartDate !== '-' || displayEndDate !== '-' ? '-' : null);

  // 4. Total Scope: Priority: Effective Scope (handles Manual Override vs Excel) -> Manual Fallback -> Excel -> '-'
  const isManualSource = Boolean(
    dashboard.is_manual_override ||
    (dashboard.scope_source && String(dashboard.scope_source).toUpperCase() !== 'EXCEL')
  );
  const manualAg = dashboard.manual_ag_scope;
  const manualUg = dashboard.manual_ug_scope;
  let totalScopeNum = null;
  if (dashboard.effective_total_scope !== null && dashboard.effective_total_scope !== undefined && !isNaN(Number(dashboard.effective_total_scope))) {
    totalScopeNum = Number(dashboard.effective_total_scope);
  } else if (isManualSource && ((manualAg !== null && manualAg !== undefined) || (manualUg !== null && manualUg !== undefined))) {
    totalScopeNum = (Number(manualAg) || 0) + (Number(manualUg) || 0);
  } else if (isManualSource && dashboard.manual_total_scope !== null && dashboard.manual_total_scope !== undefined) {
    totalScopeNum = Number(dashboard.manual_total_scope);
  } else if (dashboard.excel_total_scope !== null && dashboard.excel_total_scope !== undefined) {
    totalScopeNum = Number(dashboard.excel_total_scope);
  } else if ((manualAg !== null && manualAg !== undefined) || (manualUg !== null && manualUg !== undefined)) {
    totalScopeNum = (Number(manualAg) || 0) + (Number(manualUg) || 0);
  } else if (dashboard.manual_total_scope !== null && dashboard.manual_total_scope !== undefined) {
    totalScopeNum = Number(dashboard.manual_total_scope);
  }
  const displayTotalScope = (totalScopeNum !== null && !isNaN(totalScopeNum) && totalScopeNum >= 0)
    ? Math.round(totalScopeNum).toLocaleString('en-IN')
    : '-';

  // 5. Total InchDia: Issued Status Total Scope (UG + AG) Inch Dia
  const displayTotalInchDia = (dashboard.total_inchdia !== null && dashboard.total_inchdia !== undefined && Number(dashboard.total_inchdia) > 0)
    ? Math.round(Number(dashboard.total_inchdia)).toLocaleString('en-IN')
    : (dashboard.total_inchdia === 0 ? '0' : '-');

  // 6. Overall Progress: Single source of truth directly from dashboard data
  // Strictly display component reusing the existing dashboard Overall Progress
  const rawProgress = dashboard.overall_progress ?? dashboard.overall_project_progress ?? dashboard.display_progress_percentage;
  let overallProgress = null;
  if (rawProgress !== null && rawProgress !== undefined && rawProgress !== '' && !isNaN(Number(rawProgress))) {
    overallProgress = Math.min(100.0, Math.max(0.0, Number(rawProgress)));
  }

  const displayProgressStr = overallProgress !== null ? formatPercentage(overallProgress, { decimals: 1 }) : '-';
  const progressPct = overallProgress !== null ? overallProgress : 0;

  // Stable 5-Color Theme based on Dashboard ID:
  // Theme 0: Blue -> Indigo
  // Theme 1: Teal -> Cyan
  // Theme 2: Purple -> Blue
  // Theme 3: Emerald -> Teal
  // Theme 4: Orange -> Coral
  const rawId = Number(dashboard.id) || (cardIndex + 1);
  const themeIndex = ((Math.abs(rawId) - 1) % 5 + 5) % 5;
  const themeClass = `project-card-theme-${themeIndex}`;

  // Clean project name (e.g. "RCF-NPK" instead of "RCF-NPK Dashboard")
  const rawName = dashboard.project_name || dashboard.name || 'Project';
  const projectName = rawName.replace(/\s+Dashboard$/i, '');

  let displayTimeline = '-';
  if (displayStartDate !== '-' || displayEndDate !== '-') {
    if (displayStartDate !== '-' && displayEndDate !== '-') {
      displayTimeline = `${displayStartDate} → ${displayEndDate}`;
    } else {
      displayTimeline = displayStartDate !== '-' ? displayStartDate : displayEndDate;
    }
  }

  const isHorizontalHero = layout === 'horizontal-hero' || (!isMonitoring && layout !== 'compact');

  const rawRole = (currentUser?.role || '').toUpperCase();
  const isUserManager = rawRole === 'USER_MANAGER' || rawRole === 'USER_MANAGEMENT_ADMIN';
  const isProjectAdmin = !isUserManager && (rawRole === 'PROJECT_ADMIN' || rawRole === 'ADMIN' || !currentUser || !currentUser.role);

  return (
    <div
      className={`project-card-glass ${themeClass} ${isHorizontalHero ? 'project-card-horizontal-hero' : ''}`}
      style={{
        animationDelay: `${(cardIndex % 10) * 70}ms`
      }}
    >
      {/* Background Subtle Corporate Architectural Curves */}
      <svg
        style={{
          position: 'absolute',
          top: 0,
          right: 0,
          width: isHorizontalHero ? '180px' : '140px',
          height: isHorizontalHero ? '180px' : '140px',
          pointerEvents: 'none',
          color: 'var(--curve-color)',
          zIndex: 0
        }}
        viewBox="0 0 200 200"
        fill="none"
      >
        <circle cx="170" cy="30" r="110" stroke="currentColor" strokeWidth="18" opacity="0.32" />
        <circle cx="170" cy="30" r="70" stroke="currentColor" strokeWidth="10" opacity="0.40" />
        <path d="M40 170 C90 100, 130 150, 195 65" stroke="currentColor" strokeWidth="7" strokeLinecap="round" opacity="0.36" />
      </svg>

      {/* Top Header: Project Name & Overall Progress / Status Badge */}
      <div style={{
        position: 'relative',
        zIndex: 1,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '8px',
        width: '100%',
        boxSizing: 'border-box',
        marginBottom: isHorizontalHero ? '12px' : '8px'
      }}>
        {/* Project Name */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: isHorizontalHero ? '10px' : '8px',
          overflow: 'hidden',
          minWidth: 0,
          flex: '1 1 auto'
        }}>
          <div style={{
            width: isHorizontalHero ? '36px' : '28px',
            height: isHorizontalHero ? '36px' : '28px',
            borderRadius: isHorizontalHero ? '10px' : '8px',
            background: 'var(--card-accent-subtle)',
            border: '1px solid var(--card-accent-border)',
            color: 'var(--card-accent)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0
          }}>
            <Layers size={isHorizontalHero ? 18 : 15} />
          </div>
          <h3
            style={{
              fontSize: isHorizontalHero ? '19px' : '16px',
              fontWeight: 800,
              color: 'var(--text-primary)',
              margin: 0,
              letterSpacing: '-0.3px',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              minWidth: 0
            }}
            title={projectName}
          >
            {projectName}
          </h3>
        </div>

        {/* Monitoring Center: Health Badge + Progress */}
        {isMonitoring ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
            <span style={{
              background: badgeBg,
              backdropFilter: 'blur(8px)',
              WebkitBackdropFilter: 'blur(8px)',
              border: `1px solid ${badgeBorder}`,
              color: badgeColor,
              fontSize: '10px',
              fontWeight: 750,
              padding: '2.5px 7px',
              borderRadius: '20px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              flexShrink: 0,
              whiteSpace: 'nowrap',
              boxShadow: '0 2px 4px rgba(0,0,0,0.03)'
            }}>
              <BadgeIcon size={10.5} />
              <span>{badgeText}</span>
            </span>
            <div style={{
              display: 'flex',
              alignItems: 'baseline',
              gap: '3px',
              flexShrink: 0,
              background: 'rgba(15, 23, 42, 0.45)',
              backdropFilter: 'blur(4px)',
              WebkitBackdropFilter: 'blur(4px)',
              padding: '2px 7px',
              borderRadius: '6px',
              border: '1px solid rgba(255, 255, 255, 0.12)',
              whiteSpace: 'nowrap'
            }}>
              <span style={{
                fontSize: '14.5px',
                fontWeight: 800,
                color: '#FFFFFF',
                fontFamily: 'var(--font-mono)'
              }}>
                {displayProgressStr}
              </span>
              <span style={{
                fontSize: '8.5px',
                fontWeight: 750,
                color: '#FFFFFF',
                letterSpacing: '0.4px'
              }}>
                PROGRESS
              </span>
            </div>
          </div>
        ) : (
          /* Create Dashboard: Overall Progress Percentage */
          <div style={{
            display: 'flex',
            alignItems: 'baseline',
            gap: '5px',
            flexShrink: 0,
            background: 'rgba(15, 23, 42, 0.45)',
            backdropFilter: 'blur(4px)',
            WebkitBackdropFilter: 'blur(4px)',
            padding: '2.5px 9px',
            borderRadius: '6px',
            border: '1px solid rgba(255, 255, 255, 0.12)',
            whiteSpace: 'nowrap'
          }}>
            <span style={{
              fontSize: '16px',
              fontWeight: 800,
              color: '#FFFFFF',
              fontFamily: 'var(--font-mono)'
            }}>
              {displayProgressStr}
            </span>
            <span style={{
              fontSize: '9px',
              fontWeight: 750,
              color: '#FFFFFF',
              letterSpacing: '0.5px'
            }}>
              PROGRESS
            </span>
          </div>
        )}
      </div>

      {/* Progress Bar (Exact 20px gap below bar as required) */}
      <div style={{
        position: 'relative',
        zIndex: 1,
        width: '100%',
        height: isHorizontalHero ? '8px' : '6px',
        background: 'var(--progress-track-bg, rgba(0, 0, 0, 0.08))',
        borderRadius: '4px',
        overflow: 'hidden',
        marginBottom: isHorizontalHero ? '20px' : '10px'
      }}>
        <div style={{
          width: `${progressPct}%`,
          height: '100%',
          background: 'var(--progress-fill)',
          borderRadius: '4px',
          transition: 'width 0.4s ease'
        }} />
      </div>

      {/* Executive Key Project Metrics Panel (Exact 20px gap below panel as required) */}
      <div style={{
        position: 'relative',
        zIndex: 1,
        background: 'var(--metric-panel-bg)',
        borderRadius: isHorizontalHero ? '16px' : '12px',
        padding: isHorizontalHero ? '16px 14px' : '10px 12px',
        border: '1px solid var(--metric-panel-border)',
        backdropFilter: 'blur(10px)',
        WebkitBackdropFilter: 'blur(10px)',
        display: 'flex',
        flexDirection: 'column',
        gap: isHorizontalHero ? '12px' : '8px',
        marginBottom: isHorizontalHero ? '20px' : '10px',
        width: '100%',
        boxSizing: 'border-box'
      }}>
        {/* Top Row: Total Scope & Total InchDia */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
          {/* Total Scope */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 }}>
            <span style={{
              fontSize: isHorizontalHero ? '10px' : '9.5px',
              fontWeight: 800,
              color: 'var(--text-muted)',
              letterSpacing: '0.5px',
              textTransform: 'uppercase'
            }}>
              TOTAL SCOPE
            </span>
            <div style={{
              fontSize: isHorizontalHero ? '23px' : '18px',
              fontWeight: 800,
              color: totalScopeNum ? 'var(--card-accent)' : 'var(--text-muted)',
              fontFamily: 'var(--font-mono)',
              lineHeight: 1.15,
              letterSpacing: '-0.4px',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap'
            }}>
              {displayTotalScope}
            </div>
          </div>

          {/* Total InchDia */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 }}>
            <span style={{
              fontSize: isHorizontalHero ? '10px' : '9.5px',
              fontWeight: 800,
              color: 'var(--text-muted)',
              letterSpacing: '0.5px',
              textTransform: 'uppercase'
            }}>
              TOTAL ISSUED INCHDIA
            </span>
            <div style={{
              fontSize: isHorizontalHero ? '23px' : '18px',
              fontWeight: 800,
              color: 'var(--text-primary)',
              fontFamily: 'var(--font-mono)',
              lineHeight: 1.15,
              letterSpacing: '-0.4px',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap'
            }}>
              {displayTotalInchDia}
            </div>
          </div>
        </div>

        {/* Inner Divider */}
        <div style={{ height: '1px', background: 'var(--metric-panel-border)', opacity: 0.6 }} />

        {/* Bottom Row: Users & Project Timeline */}
        <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '10px', alignItems: 'center' }}>
          {/* Users */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: '52px' }}>
            <span style={{
              fontSize: isHorizontalHero ? '10px' : '9.5px',
              fontWeight: 750,
              color: 'var(--text-muted)',
              letterSpacing: '0.3px',
              textTransform: 'uppercase',
              display: 'flex',
              alignItems: 'center',
              gap: '4px'
            }}>
              <Users size={isHorizontalHero ? 12 : 10} style={{ color: 'var(--card-accent)' }} />
              USERS
            </span>
            <div style={{
              fontSize: isHorizontalHero ? '17px' : '14.5px',
              fontWeight: 800,
              color: 'var(--text-primary)',
              fontFamily: 'var(--font-mono)',
              lineHeight: 1.2
            }}>
              {displayUsers}
            </div>
          </div>

          {/* Project Timeline & Total Months */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', overflow: 'hidden', minWidth: 0 }}>
            <span style={{
              fontSize: isHorizontalHero ? '10px' : '9.5px',
              fontWeight: 750,
              color: 'var(--text-muted)',
              letterSpacing: '0.3px',
              textTransform: 'uppercase',
              display: 'flex',
              alignItems: 'center',
              gap: '4px'
            }}>
              <Calendar size={isHorizontalHero ? 12 : 10} style={{ color: 'var(--card-accent)' }} />
              TIMELINE
            </span>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1px', minWidth: 0 }}>
              <div style={{
                fontSize: isHorizontalHero ? '11px' : '10.5px',
                fontWeight: 700,
                color: 'var(--text-primary)',
                fontFamily: 'var(--font-mono)',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                lineHeight: 1.2
              }} title={displayTimeline}>
                {displayTimeline}
              </div>
              {displayTotalMonths && displayTotalMonths !== '-' ? (
                <div style={{
                  fontSize: isHorizontalHero ? '10.5px' : '10px',
                  fontWeight: 800,
                  color: 'var(--card-accent)',
                  lineHeight: 1.2,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px'
                }}>
                  <Clock size={isHorizontalHero ? 11 : 9.5} />
                  <span>{displayTotalMonths}</span>
                </div>
              ) : (displayTimeline === '-' ? (
                <div style={{
                  fontSize: isHorizontalHero ? '10px' : '9.5px',
                  color: 'var(--text-muted)',
                  lineHeight: 1.2
                }}>
                  -
                </div>
              ) : null)}
            </div>
          </div>
        </div>
      </div>

      {/* Card Action Controls (Anchored cleanly at bottom) */}
      <div style={{
        position: 'relative',
        zIndex: 1,
        width: '100%',
        boxSizing: 'border-box',
        marginTop: isHorizontalHero ? 'auto' : '14px'
      }}>
        {(!isMonitoring || !isProjectAdmin) ? (
          /* CREATE DASHBOARD VIEW OR STANDARD USER VIEW: ONLY Open Dashboard button (Full Width) */
          <button
            type="button"
            disabled={isOpening || isAnyOpening}
            onClick={(e) => {
              e.stopPropagation();
              if (!isOpening && !isAnyOpening && onOpen) {
                onOpen(dashboard);
              }
            }}
            className="project-card-primary-btn"
            style={{
              width: '100%',
              height: !isMonitoring ? '44px' : '40px',
              borderRadius: !isMonitoring ? '12px' : '10px',
              fontSize: !isMonitoring ? '13.5px' : '12.5px',
              fontWeight: 750,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '8px',
              boxSizing: 'border-box'
            }}
            title="Open Dashboard"
          >
            {isOpening ? (
              <>
                <Loader2 size={16} className="spin" />
                <span>Opening Dashboard...</span>
              </>
            ) : (
              <>
                <span>Open Dashboard</span>
                <ArrowRight size={16} />
              </>
            )}
          </button>
        ) : (
          /* MONITORING CENTER VIEW (PROJECT ADMIN): Single horizontal row: [ Open Dashboard → ] [ ↻ ] [ ⓘ ] [ 🗑 ] */
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '7px',
            width: '100%',
            flexWrap: 'nowrap',
            boxSizing: 'border-box'
          }}>
            {/* 1. Open Dashboard (Primary action, flexible width) */}
            <button
              type="button"
              disabled={isOpening || isAnyOpening}
              onClick={(e) => {
                e.stopPropagation();
                if (!isOpening && !isAnyOpening && onOpen) {
                  onOpen(dashboard);
                }
              }}
              className="project-card-primary-btn"
              style={{
                flex: 1,
                minWidth: 0,
                height: '40px',
                borderRadius: '10px',
                fontSize: '12.5px',
                fontWeight: 700,
                padding: '0 8px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
                whiteSpace: 'nowrap',
                boxSizing: 'border-box'
              }}
              title="Open Dashboard"
            >
              {isOpening ? (
                <>
                  <Loader2 size={13} className="spin" />
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>Opening...</span>
                </>
              ) : (
                <>
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>Open Dashboard</span>
                  <ArrowRight size={13} style={{ flexShrink: 0 }} />
                </>
              )}
            </button>

            {/* 2. Refresh Data (Compact square icon button) */}
            {onRefresh && (
              <button
                type="button"
                title="Refresh Data"
                disabled={isRefreshing}
                onClick={(e) => {
                  e.stopPropagation();
                  if (!isRefreshing && onRefresh) onRefresh(dashboard);
                }}
                className="project-card-action-refresh-btn"
                aria-label="Refresh Data"
                style={{
                  width: '40px',
                  height: '40px',
                  minWidth: '40px',
                  flex: '0 0 40px',
                  flexShrink: 0,
                  boxSizing: 'border-box'
                }}
              >
                <RefreshCw size={15} className={isRefreshing ? 'spin' : ''} />
              </button>
            )}

            {/* 3. Project Details (Compact square icon button) */}
            {onViewDetails && (
              <button
                type="button"
                title="Project Details"
                onClick={(e) => {
                  e.stopPropagation();
                  if (onViewDetails) onViewDetails(dashboard);
                }}
                className="project-card-action-info-btn"
                aria-label="Project Details"
                style={{
                  width: '40px',
                  height: '40px',
                  minWidth: '40px',
                  flex: '0 0 40px',
                  flexShrink: 0,
                  boxSizing: 'border-box'
                }}
              >
                <Info size={16} />
              </button>
            )}

            {/* 4. Delete Dashboard (Compact square icon button with confirmation) */}
            {onDelete && (
              <button
                type="button"
                title="Delete Dashboard"
                onClick={(e) => {
                  e.stopPropagation();
                  if (onDelete) onDelete(dashboard);
                }}
                className="project-card-action-delete-btn"
                aria-label="Delete Dashboard"
                style={{
                  width: '40px',
                  height: '40px',
                  minWidth: '40px',
                  flex: '0 0 40px',
                  flexShrink: 0,
                  boxSizing: 'border-box'
                }}
              >
                <Trash2 size={15} />
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
