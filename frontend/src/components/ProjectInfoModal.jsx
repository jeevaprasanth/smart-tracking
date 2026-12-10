import React, { useEffect, useRef } from 'react';
import {
  Layers, X, FileSpreadsheet, CheckCircle2, Clock,
  FolderArchive, AlertTriangle, AlertCircle,
  Info, Target, Activity, Users, Calendar, TrendingUp
} from 'lucide-react';
import { formatISTDateTime } from '../utils/dateTime.js';
import ModalBackdrop from './ModalBackdrop.jsx';
import { formatPercentage } from '../utils/formatters.js';

export default function ProjectInfoModal({
  isOpen,
  dashboard: dashboardProp,
  statusInfo,
  onClose
}) {
  const lastDashboardRef = useRef(dashboardProp);
  if (dashboardProp) {
    lastDashboardRef.current = dashboardProp;
  }
  const dashboard = dashboardProp || lastDashboardRef.current;

  // ESC key to close modal
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!dashboard) return null;

  // Status info computation
  let statusBadge = null;
  if (statusInfo) {
    if (!statusInfo.folder_exists || !statusInfo.all_files_exist) {
      statusBadge = {
        text: 'Source Missing',
        color: '#EF4444',
        bg: 'rgba(239, 68, 68, 0.12)',
        border: 'rgba(239, 68, 68, 0.3)',
        Icon: AlertCircle
      };
    } else if (statusInfo.has_updates) {
      statusBadge = {
        text: 'Update Detected',
        color: '#D97706',
        bg: 'rgba(245, 158, 11, 0.14)',
        border: 'rgba(245, 158, 11, 0.32)',
        Icon: AlertTriangle
      };
    } else {
      statusBadge = {
        text: 'Healthy / Synced',
        color: '#059669',
        bg: 'rgba(16, 185, 129, 0.12)',
        border: 'rgba(16, 185, 129, 0.3)',
        Icon: CheckCircle2
      };
    }
  } else {
    statusBadge = {
      text: 'Healthy',
      color: '#059669',
      bg: 'rgba(16, 185, 129, 0.12)',
      border: 'rgba(16, 185, 129, 0.3)',
      Icon: CheckCircle2
    };
  }

  // 1. Users calculation
  const displayUsers = (dashboard.users_count !== null && dashboard.users_count !== undefined)
    ? String(dashboard.users_count)
    : '-';

  // 2. Project Start Date & End Date
  const displayStartDate = dashboard.project_start_date || '-';
  const displayEndDate = dashboard.project_end_date || '-';
  const displayTimeline = (displayStartDate !== '-' || displayEndDate !== '-')
    ? `${displayStartDate} to ${displayEndDate}`
    : '-';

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
    : null;

  // 3. Total Scope (Priority: Effective Scope -> Manual Override -> Excel Scope -> '-')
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

  // 4. Total InchDia
  const displayTotalInchDia = (dashboard.total_inchdia !== null && dashboard.total_inchdia !== undefined && Number(dashboard.total_inchdia) > 0)
    ? Math.round(Number(dashboard.total_inchdia)).toLocaleString('en-IN')
    : (dashboard.total_inchdia === 0 ? '0' : '-');

  // 5. Overall Progress
  const rawProgress = dashboard.overall_progress ?? dashboard.overall_project_progress ?? dashboard.display_progress_percentage;
  let overallProgress = null;
  if (rawProgress !== null && rawProgress !== undefined && rawProgress !== '' && !isNaN(Number(rawProgress))) {
    overallProgress = Math.min(100.0, Math.max(0.0, Number(rawProgress)));
  }
  const displayProgressStr = overallProgress !== null ? formatPercentage(overallProgress, { decimals: 1 }) : '-';
  const progressPct = overallProgress !== null ? overallProgress : 0;

  // 6. Source Type
  const sourceType = dashboard.source_type || (dashboard.folder_path ? 'Folder Source' : 'Direct File Selection');

  return (
    <ModalBackdrop isOpen={isOpen && Boolean(dashboard)} onClose={onClose}>
      <div
        className="popup-scale-in"
        style={{
          background: 'var(--bg-card)',
          border: '1px solid var(--border-color)',
          borderRadius: '24px',
          width: '100%',
          maxWidth: '580px',
          padding: '24px 26px 20px',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.35)',
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          maxHeight: '92vh',
          boxSizing: 'border-box'
        }}
      >
        {/* Top Right Close [X] Button */}
        <button
          type="button"
          onClick={onClose}
          aria-label="Close dialog"
          style={{
            position: 'absolute',
            top: '18px',
            right: '18px',
            background: 'var(--bg-input)',
            border: '1px solid var(--border-color)',
            color: 'var(--text-muted)',
            borderRadius: '10px',
            width: '32px',
            height: '32px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            transition: 'all 0.15s ease'
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.color = 'var(--text-primary)';
            e.currentTarget.style.borderColor = 'var(--primary-blue)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.color = 'var(--text-muted)';
            e.currentTarget.style.borderColor = 'var(--border-color)';
          }}
        >
          <X size={16} />
        </button>

        {/* Modal Header */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '12px',
          marginBottom: '16px',
          paddingRight: '36px'
        }}>
          {/* Info Icon Shell */}
          <div style={{
            width: '44px',
            height: '44px',
            borderRadius: '13px',
            background: 'rgba(79, 70, 229, 0.12)',
            color: '#4F46E5',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
            boxShadow: '0 4px 14px rgba(79, 70, 229, 0.2)'
          }}>
            <Info size={22} />
          </div>

          <div>
            <h3 style={{
              fontSize: '18px',
              fontWeight: 800,
              color: 'var(--text-primary)',
              margin: '0 0 2px 0',
              letterSpacing: '-0.3px'
            }}>
              Project Details
            </h3>
            <p style={{
              fontSize: '12px',
              color: 'var(--text-muted)',
              margin: 0,
              lineHeight: 1.3
            }}>
              {/* View-only project scope, metrics, source and timeline */}
            </p>
          </div>
        </div>

        {/* Modal Metadata Body (Scrollable if height exceeds screen) */}
        <div style={{
          background: 'var(--bg-input)',
          borderRadius: '16px',
          border: '1px solid var(--border-color)',
          padding: '16px 18px',
          display: 'flex',
          flexDirection: 'column',
          gap: '12px',
          fontSize: '13px',
          overflowY: 'auto',
          maxHeight: 'calc(92vh - 170px)'
        }}>
          {/* 1. Dashboard Name & Status Badge */}
          <div style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: '12px',
            flexWrap: 'wrap'
          }}>
            <div style={{ minWidth: 0, flex: '1 1 240px' }}>
              <span style={{
                fontSize: '10.5px',
                color: 'var(--text-muted)',
                textTransform: 'uppercase',
                fontWeight: 700,
                letterSpacing: '0.6px'
              }}>
                Dashboard Name
              </span>
              <div style={{
                fontSize: '16px',
                fontWeight: 800,
                color: 'var(--text-primary)',
                marginTop: '2px',
                wordBreak: 'break-word',
                lineHeight: 1.25
              }}>
                {dashboard.name}
              </div>
            </div>

            {statusBadge && (
              <span style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                background: statusBadge.bg,
                border: `1px solid ${statusBadge.border}`,
                color: statusBadge.color,
                padding: '4px 10px',
                borderRadius: '8px',
                fontSize: '11.5px',
                fontWeight: 700,
                flexShrink: 0
              }}>
                <statusBadge.Icon size={13} />
                <span>{statusBadge.text}</span>
              </span>
            )}
          </div>

          {/* 2. Key Project Metrics Grid (4 Compact Cards) */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(2, 1fr)',
            gap: '10px',
            paddingTop: '10px',
            borderTop: '1px solid var(--border-color)'
          }}>
            {/* Total Scope */}
            <div style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border-color)',
              borderRadius: '11px',
              padding: '10px 12px',
              display: 'flex',
              flexDirection: 'column',
              gap: '3px'
            }}>
              <span style={{
                fontSize: '10px',
                fontWeight: 700,
                color: 'var(--text-muted)',
                textTransform: 'uppercase',
                letterSpacing: '0.5px',
                display: 'flex',
                alignItems: 'center',
                gap: '5px'
              }}>
                <Target size={12} style={{ color: '#0288D1' }} />
                <span>TOTAL SCOPE</span>
              </span>
              <div style={{
                fontSize: '15px',
                fontWeight: 800,
                color: 'var(--text-primary)',
                fontFamily: 'var(--font-mono)'
              }}>
                {displayTotalScope}
              </div>
            </div>

            {/* Total InchDia */}
            <div style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border-color)',
              borderRadius: '11px',
              padding: '10px 12px',
              display: 'flex',
              flexDirection: 'column',
              gap: '3px'
            }}>
              <span style={{
                fontSize: '10px',
                fontWeight: 700,
                color: 'var(--text-muted)',
                textTransform: 'uppercase',
                letterSpacing: '0.5px',
                display: 'flex',
                alignItems: 'center',
                gap: '5px'
              }}>
                <Activity size={12} style={{ color: '#7C3AED' }} />
                <span>TOTAL ISSUED INCHDIA</span>
              </span>
              <div style={{
                fontSize: '15px',
                fontWeight: 800,
                color: 'var(--text-primary)',
                fontFamily: 'var(--font-mono)'
              }}>
                {displayTotalInchDia}
              </div>
            </div>

            {/* Overall Progress */}
            <div style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border-color)',
              borderRadius: '11px',
              padding: '10px 12px',
              display: 'flex',
              flexDirection: 'column',
              gap: '4px'
            }}>
              <span style={{
                fontSize: '10px',
                fontWeight: 700,
                color: 'var(--text-muted)',
                textTransform: 'uppercase',
                letterSpacing: '0.5px',
                display: 'flex',
                alignItems: 'center',
                gap: '5px'
              }}>
                <TrendingUp size={12} style={{ color: '#059669' }} />
                <span>OVERALL PROGRESS</span>
              </span>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{
                  fontSize: '15px',
                  fontWeight: 800,
                  color: progressPct >= 100 ? '#059669' : 'var(--text-primary)',
                  fontFamily: 'var(--font-mono)'
                }}>
                  {displayProgressStr}
                </span>
                <span style={{
                  fontSize: '10px',
                  fontWeight: 700,
                  color: progressPct >= 100 ? '#059669' : '#0288D1',
                  background: progressPct >= 100 ? 'rgba(5, 150, 105, 0.12)' : 'rgba(2, 136, 209, 0.12)',
                  padding: '2px 6px',
                  borderRadius: '5px'
                }}>
                  {progressPct >= 100 ? 'Completed' : 'In Progress'}
                </span>
              </div>
            </div>

            {/* Total Users */}
            <div style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border-color)',
              borderRadius: '11px',
              padding: '10px 12px',
              display: 'flex',
              flexDirection: 'column',
              gap: '3px'
            }}>
              <span style={{
                fontSize: '10px',
                fontWeight: 700,
                color: 'var(--text-muted)',
                textTransform: 'uppercase',
                letterSpacing: '0.5px',
                display: 'flex',
                alignItems: 'center',
                gap: '5px'
              }}>
                <Users size={12} style={{ color: '#D97706' }} />
                <span>USERS</span>
              </span>
              <div style={{
                fontSize: '15px',
                fontWeight: 800,
                color: 'var(--text-primary)',
                fontFamily: 'var(--font-mono)'
              }}>
                {displayUsers}
              </div>
            </div>
          </div>

          {/* 3. Project Name / Unit & Sheet: Main */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: '12px',
            paddingTop: '10px',
            borderTop: '1px solid var(--border-color)'
          }}>
            <div>
              <span style={{
                fontSize: '10.5px',
                color: 'var(--text-muted)',
                textTransform: 'uppercase',
                fontWeight: 700,
                letterSpacing: '0.5px'
              }}>
                Project Name
              </span>
              <div style={{
                fontSize: '13.5px',
                fontWeight: 700,
                color: 'var(--primary-blue)',
                marginTop: '3px',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}>
                <Layers size={14} />
                <span>{dashboard.project_name || 'Unit-1'}</span>
              </div>
            </div>

            <div>
              <span style={{
                fontSize: '10.5px',
                color: 'var(--text-muted)',
                textTransform: 'uppercase',
                fontWeight: 700,
                letterSpacing: '0.5px'
              }}>
                Sheet
              </span>
              <div style={{ marginTop: '3px' }}>
                <span style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  background: 'rgba(16, 185, 129, 0.12)',
                  color: '#059669',
                  border: '1px solid rgba(16, 185, 129, 0.3)',
                  padding: '2px 8px',
                  borderRadius: '6px',
                  fontSize: '12px',
                  fontWeight: 700,
                  fontFamily: 'var(--font-mono)'
                }}>
                  <CheckCircle2 size={12} />
                  <span>{dashboard.selected_sheet || 'Main'}</span>
                </span>
              </div>
            </div>
          </div>

          {/* 4. Project Timeline */}
          <div style={{ paddingTop: '10px', borderTop: '1px solid var(--border-color)' }}>
            <span style={{
              fontSize: '10.5px',
              color: 'var(--text-muted)',
              textTransform: 'uppercase',
              fontWeight: 700,
              letterSpacing: '0.5px',
              display: 'flex',
              alignItems: 'center',
              gap: '5px'
            }}>
              <Calendar size={12} style={{ color: 'var(--primary-blue)' }} />
              <span>Project Timeline</span>
            </span>
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              marginTop: '4px',
              flexWrap: 'wrap'
            }}>
              <div style={{
                fontSize: '13px',
                fontWeight: 700,
                color: 'var(--text-primary)',
                fontFamily: 'var(--font-mono)'
              }}>
                {displayTimeline}
              </div>
              {displayTotalMonths && (
                <span style={{
                  fontSize: '11px',
                  fontWeight: 800,
                  color: 'var(--primary-blue)',
                  background: 'rgba(37, 99, 235, 0.10)',
                  border: '1px solid rgba(37, 99, 235, 0.25)',
                  padding: '2px 8px',
                  borderRadius: '6px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px'
                }}>
                  <Clock size={11} />
                  <span>{displayTotalMonths}</span>
                </span>
              )}
            </div>
          </div>

          {/* 5. Source Type & Source Folder */}
          <div style={{ paddingTop: '10px', borderTop: '1px solid var(--border-color)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
              <span style={{
                fontSize: '10.5px',
                color: 'var(--text-muted)',
                textTransform: 'uppercase',
                fontWeight: 700,
                letterSpacing: '0.5px',
                display: 'flex',
                alignItems: 'center',
                gap: '5px'
              }}>
                <FolderArchive size={12} style={{ color: '#0288D1' }} />
                <span>Source Folder</span>
              </span>
              <span style={{
                fontSize: '11px',
                color: 'var(--text-secondary)',
                fontWeight: 600,
                background: 'var(--bg-card)',
                padding: '2px 8px',
                borderRadius: '6px',
                border: '1px solid var(--border-color)'
              }}>
                {sourceType}
              </span>
            </div>
            <div style={{
              fontSize: '12px',
              fontFamily: 'var(--font-mono)',
              color: 'var(--text-secondary)',
              marginTop: '4px',
              wordBreak: 'break-all',
              background: 'var(--bg-card)',
              padding: '8px 12px',
              borderRadius: '8px',
              border: '1px solid var(--border-color)'
            }}>
              {dashboard.folder_path || '-'}
            </div>
          </div>

          {/* 6. Excel File / Files */}
          <div style={{ paddingTop: '10px', borderTop: '1px solid var(--border-color)' }}>
            <span style={{
              fontSize: '10.5px',
              color: 'var(--text-muted)',
              textTransform: 'uppercase',
              fontWeight: 700,
              letterSpacing: '0.5px',
              display: 'flex',
              alignItems: 'center',
              gap: '5px'
            }}>
              <FileSpreadsheet size={12} style={{ color: '#059669' }} />
              <span>Excel File / Files</span>
            </span>
            <div style={{
              marginTop: '6px',
              display: 'flex',
              flexDirection: 'column',
              gap: '5px',
              maxHeight: '110px',
              overflowY: 'auto'
            }}>
              {(dashboard.file_paths && dashboard.file_paths.length > 0) ? (
                dashboard.file_paths.map((fp, i) => (
                  <div
                    key={i}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      fontSize: '12px',
                      fontFamily: 'var(--font-mono)',
                      color: 'var(--text-primary)',
                      background: 'var(--bg-card)',
                      padding: '6px 10px',
                      borderRadius: '8px',
                      border: '1px solid var(--border-color)'
                    }}
                    title={fp}
                  >
                    <FileSpreadsheet size={13} style={{ color: '#059669', flexShrink: 0 }} />
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {fp.split(/[/\\]/).pop()}
                    </span>
                  </div>
                ))
              ) : (
                <div style={{
                  fontSize: '12px',
                  color: 'var(--text-muted)',
                  fontStyle: 'italic',
                  padding: '4px 0'
                }}>
                  No Excel files recorded
                </div>
              )}
            </div>
          </div>

          {/* 7. Created Date & Last Refreshed */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(2, 1fr)',
            gap: '10px',
            paddingTop: '10px',
            borderTop: '1px solid var(--border-color)'
          }}>
            <div>
              <span style={{
                fontSize: '10px',
                color: 'var(--text-muted)',
                textTransform: 'uppercase',
                fontWeight: 700,
                letterSpacing: '0.5px',
                display: 'flex',
                alignItems: 'center',
                gap: '4px'
              }}>
                <Clock size={11} />
                <span>Created Date</span>
              </span>
              <div style={{
                fontSize: '12px',
                color: 'var(--text-primary)',
                marginTop: '3px',
                fontWeight: 600
              }}>
                {dashboard.created_at ? formatISTDateTime(dashboard.created_at) : '-'}
              </div>
            </div>

            <div>
              <span style={{
                fontSize: '10px',
                color: 'var(--text-muted)',
                textTransform: 'uppercase',
                fontWeight: 700,
                letterSpacing: '0.5px',
                display: 'flex',
                alignItems: 'center',
                gap: '4px'
              }}>
                <Clock size={11} />
                <span>Last Refreshed</span>
              </span>
              <div style={{
                fontSize: '12px',
                color: 'var(--text-primary)',
                marginTop: '3px',
                fontWeight: 600
              }}>
                {dashboard.last_refreshed_at ? formatISTDateTime(dashboard.last_refreshed_at) : 'Not yet refreshed'}
              </div>
            </div>
          </div>
        </div>

        {/* Modal Action Footer: View-Only [ Close ] */}
        <div style={{
          marginTop: '16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'flex-end',
          gap: '12px'
        }}>
          <button
            type="button"
            onClick={onClose}
            style={{
              background: 'var(--gradient-primary)',
              color: '#FFFFFF',
              border: 'none',
              borderRadius: '11px',
              padding: '9px 24px',
              fontSize: '13px',
              fontWeight: 700,
              cursor: 'pointer',
              boxShadow: '0 4px 14px rgba(67, 85, 219, 0.35)',
              transition: 'opacity 0.15s ease'
            }}
            onMouseEnter={(e) => { e.currentTarget.style.opacity = '0.9'; }}
            onMouseLeave={(e) => { e.currentTarget.style.opacity = '1'; }}
          >
            Close
          </button>
        </div>
      </div>
    </ModalBackdrop>
  );
}
