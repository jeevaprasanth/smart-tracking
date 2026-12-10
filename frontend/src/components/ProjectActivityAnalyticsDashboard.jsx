import React, { useState, useRef } from 'react';
import {
  Layers,
  TrendingUp,
  PieChart,
  Download,
  Loader2,
  FileText
} from 'lucide-react';
import { formatIndianNumber } from './CpscDashboardTable.jsx';
import { exportProjectScopePdf } from '../utils/projectScopePdfExport.js';
import { formatPercentage } from '../utils/formatters.js';

// SVG Donut Component for Completed Progress % vs Remaining %
function ActivityDonutChart({
  progressPct = 0,
  accentColor,
  remainingColor,
  size = 145,
  strokeWidth = 13,
  isHold = false,
  isProjectCompleted = false,
  hasHoldData = false,
  sublabel = 'Progress',
  centerText = null
}) {
  const [isHovered, setIsHovered] = useState(false);
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clampedProgress = Math.max(0, Math.min(100, Number(progressPct) || 0));
  const strokeDashoffset = circumference - (clampedProgress / 100) * circumference;

  return (
    <div
      style={{
        position: 'relative',
        width: `${size}px`,
        height: `${size}px`,
        margin: '0 auto',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center'
      }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        style={{
          transform: 'rotate(-90deg)',
          overflow: 'visible',
          filter: isHovered
            ? `drop-shadow(0 0 8px ${accentColor}88)`
            : 'none',
          transition: 'filter 0.3s ease'
        }}
      >
        {/* Remaining / Background Slice */}
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="transparent"
          stroke={remainingColor}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
        />

        {/* Completed / Progress Slice or Hold Arc */}
        {isHold ? (
          isProjectCompleted ? (
            /* Requirement 21: Full 100% ring when Project is fully completed */
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="transparent"
              stroke={accentColor}
              strokeWidth={strokeWidth}
              strokeDasharray={circumference}
              strokeDashoffset={0}
              strokeLinecap="round"
              style={{
                transition: 'all 340ms cubic-bezier(0.22, 1, 0.36, 1)'
              }}
            />
          ) : hasHoldData ? (
            /* Requirement 19: Qualifying Hold exists and project in progress: orange partial arc */
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="transparent"
              stroke={accentColor}
              strokeWidth={strokeWidth}
              strokeDasharray={`${circumference * 0.75} ${circumference * 0.25}`}
              strokeDashoffset={0}
              strokeLinecap="round"
              style={{
                transition: 'all 340ms cubic-bezier(0.22, 1, 0.36, 1)'
              }}
            />
          ) : null /* Requirement 20: No qualifying hold -> neutral empty ring */
        ) : (
          clampedProgress > 0 && (
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="transparent"
              stroke={accentColor}
              strokeWidth={strokeWidth}
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
              strokeLinecap="round"
              style={{
                transition: 'stroke-dashoffset 340ms cubic-bezier(0.22, 1, 0.36, 1)'
              }}
            />
          )
        )}
      </svg>

      {/* Center Text: Progress % or HOLD / NO HOLD / COMPLETED */}
      <div
        style={{
          position: 'absolute',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center',
          pointerEvents: 'none',
          userSelect: 'none'
        }}
      >
        {isHold ? (
          isProjectCompleted ? (
            <>
              <span
                style={{
                  fontSize: size > 140 ? '17px' : '14px',
                  fontWeight: 900,
                  color: accentColor,
                  lineHeight: 1,
                  letterSpacing: '0.4px'
                }}
              >
                COMPLETED
              </span>
              <span
                style={{
                  fontSize: '10px',
                  fontWeight: 700,
                  color: 'var(--text-muted)',
                  textTransform: 'uppercase',
                  letterSpacing: '0.6px',
                  marginTop: '3px'
                }}
              >
                PROJECT
              </span>
            </>
          ) : hasHoldData ? (
            <>
              <span
                style={{
                  fontSize: size > 140 ? '20px' : '17px',
                  fontWeight: 900,
                  color: accentColor,
                  lineHeight: 1,
                  letterSpacing: '0.5px'
                }}
              >
                HOLD
              </span>
              <span
                style={{
                  fontSize: '10px',
                  fontWeight: 700,
                  color: 'var(--text-muted)',
                  textTransform: 'uppercase',
                  letterSpacing: '0.6px',
                  marginTop: '3px'
                }}
              >
                STATUS
              </span>
            </>
          ) : (
            <>
              <span
                style={{
                  fontSize: size > 140 ? '18px' : '15px',
                  fontWeight: 900,
                  color: 'var(--text-muted)',
                  lineHeight: 1,
                  letterSpacing: '0.4px'
                }}
              >
                NO HOLD
              </span>
              <span
                style={{
                  fontSize: '10px',
                  fontWeight: 700,
                  color: 'var(--text-muted)',
                  textTransform: 'uppercase',
                  letterSpacing: '0.6px',
                  marginTop: '3px'
                }}
              >
                STATUS
              </span>
            </>
          )
        ) : (
          <>
            <span
              style={{
                fontSize: size > 140 ? '20px' : '17px',
                fontWeight: 800,
                color: 'var(--text-primary)',
                lineHeight: 1,
                letterSpacing: '-0.5px'
              }}
            >
              {centerText !== null ? centerText : (clampedProgress > 0 ? formatPercentage(clampedProgress, { decimals: 1 }) : '0%')}
            </span>
            <span
              style={{
                fontSize: '10px',
                fontWeight: 700,
                color: 'var(--text-muted)',
                textTransform: 'uppercase',
                letterSpacing: '0.6px',
                marginTop: '3px'
              }}
            >
              {sublabel}
            </span>
          </>
        )}
      </div>
    </div>
  );
}

// Completed Donut Card Component following the active metric filter
function ActivityDonutCard({
  title,
  subtitle,
  accentColor,
  bgTint,
  borderTint,
  remainingColor,
  progressPct,
  isScopeAvailable,
  isInchDia,
  isHold = false,
  isProjectCompleted = false,
  hasHoldData = false,
  totalValue,
  agValue,
  ugValue,
  freshValue,
  revisionValue,
  voidValue,
  deletedValue,
}) {
  const cardRef = useRef(null);
  return (
    <div
      ref={cardRef}
      style={{
        position: 'relative',
        background: 'var(--bg-card, #FFFFFF)',
        borderRadius: '16px',
        border: `1px solid ${borderTint}`,
        boxShadow: 'var(--shadow-card)',
        padding: '20px 18px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        transition: 'transform 0.2s ease, box-shadow 0.2s ease, border-color 0.2s ease',
        cursor: 'default'
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.boxShadow = '0 6px 18px rgba(0, 0, 0, 0.08)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.boxShadow = 'var(--shadow-card)';
      }}
    >
      {/* Top Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '14px'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span
            style={{
              width: '10px',
              height: '10px',
              borderRadius: '50%',
              backgroundColor: accentColor,
              boxShadow: `0 0 8px ${accentColor}`
            }}
          />
          <h4
            style={{
              margin: 0,
              fontSize: '15px',
              fontWeight: 800,
              color: 'var(--text-primary)',
              letterSpacing: '0.3px',
              textTransform: 'uppercase'
            }}
          >
            {title}
          </h4>

        </div>
        <span
          style={{
            fontSize: '11px',
            fontWeight: 700,
            padding: '3px 8px',
            borderRadius: '6px',
            background: bgTint,
            color: accentColor,
            border: `1px solid ${borderTint}`
          }}
        >
          {isHold
            ? (isProjectCompleted
                ? (hasHoldData ? 'HOLD DATA PRESENT' : 'NO HOLD')
                : (hasHoldData ? 'HOLD' : 'NO HOLD'))
            : (isScopeAvailable && progressPct !== '-' ? formatPercentage(progressPct, { decimals: 1 }) : 'No Scope')}
        </span>
      </div>

      {/* Donut Chart: Completed Progress % vs Remaining % or HOLD status */}
      <div style={{ margin: '6px 0 16px 0' }}>
        <ActivityDonutChart
          progressPct={isScopeAvailable && progressPct !== '-' ? Number(progressPct) : 0}
          accentColor={accentColor}
          remainingColor={remainingColor}
          size={145}
          strokeWidth={13}
          isHold={isHold}
          isProjectCompleted={isProjectCompleted}
          hasHoldData={hasHoldData}
          sublabel="Progress"
          centerText={isHold ? null : (isScopeAvailable && progressPct !== '-' ? formatPercentage(progressPct, { decimals: 1 }) : 'No Scope')}
        />
      </div>

      {/* Primary Metric Box: Controlled by top metric selector */}
      <div
        style={{
          background: 'var(--bg-input, #F8FAFC)',
          borderRadius: '10px',
          padding: '10px 12px',
          border: '1px solid var(--border-color)',
          marginBottom: '10px',
          textAlign: 'center'
        }}
      >
        <div
          style={{
            fontSize: '11px',
            fontWeight: 700,
            color: 'var(--text-muted)',
            textTransform: 'uppercase',
            letterSpacing: '0.5px',
            marginBottom: '3px'
          }}
        >
          {isHold
            ? (isInchDia ? 'TOTAL HOLD INCHDIA' : 'TOTAL HOLD ISO SHEETS')
            : (isInchDia ? 'TOTAL INCHDIA' : 'TOTAL ISO SHEETS')}
        </div>
        <div
          style={{
            fontSize: '18px',
            fontWeight: 800,
            color: 'var(--text-primary)',
            fontFamily: 'var(--font-mono)'
          }}
        >
          {isHold && !hasHoldData
            ? '0'
            : (totalValue !== null && totalValue !== undefined ? formatIndianNumber(totalValue) : '-')}
        </div>
      </div>

      {/* AG / UG Breakdown Row */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '8px',
          padding: '8px 12px',
          borderRadius: '8px',
          background: 'rgba(6, 182, 212, 0.04)',
          border: '1px solid rgba(6, 182, 212, 0.12)',
          fontSize: '11.5px',
          marginBottom: '10px'
        }}
      >
        <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>
          <strong style={{ color: '#0284C7' }}>AG:</strong>{' '}
          {isHold && !hasHoldData
            ? '0'
            : (agValue !== null && agValue !== undefined ? formatIndianNumber(agValue) : '-')}{' '}
          {isInchDia ? 'ID' : 'Sheets'}
        </span>
        <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>
          <strong style={{ color: '#059669' }}>UG:</strong>{' '}
          {isHold && !hasHoldData
            ? '0'
            : (ugValue !== null && ugValue !== undefined ? formatIndianNumber(ugValue) : '-')}{' '}
          {isInchDia ? 'ID' : 'Sheets'}
        </span>
      </div>

      {/* Category Breakdown: 4 Compact Boxes (2x2 Grid) */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(2, 1fr)',
          gap: '6px'
        }}
      >
        {/* Fresh Box */}
        <div
          style={{
            padding: '6px 8px',
            borderRadius: '8px',
            background: 'rgba(139, 92, 246, 0.06)',
            border: '1px solid rgba(139, 92, 246, 0.22)',
            display: 'flex',
            flexDirection: 'column',
            gap: '2px'
          }}
        >
          <span
            style={{
              fontSize: '10px',
              fontWeight: 700,
              color: '#8B5CF6',
              textTransform: 'uppercase',
              letterSpacing: '0.4px'
            }}
          >
            Fresh
          </span>
          <span
            style={{
              fontSize: '12px',
              fontWeight: 800,
              color: 'var(--text-primary)',
              fontFamily: 'var(--font-mono)'
            }}
          >
            {isHold && !hasHoldData ? '0' : (freshValue !== null && freshValue !== undefined ? formatIndianNumber(freshValue) : '-')}
          </span>
        </div>

        {/* Revision Box */}
        <div
          style={{
            padding: '6px 8px',
            borderRadius: '8px',
            background: 'rgba(249, 115, 22, 0.06)',
            border: '1px solid rgba(249, 115, 22, 0.22)',
            display: 'flex',
            flexDirection: 'column',
            gap: '2px'
          }}
        >
          <span
            style={{
              fontSize: '10px',
              fontWeight: 700,
              color: '#F97316',
              textTransform: 'uppercase',
              letterSpacing: '0.4px'
            }}
          >
            Revision
          </span>
          <span
            style={{
              fontSize: '12px',
              fontWeight: 800,
              color: 'var(--text-primary)',
              fontFamily: 'var(--font-mono)'
            }}
          >
            {isHold && !hasHoldData ? '0' : (revisionValue !== null && revisionValue !== undefined ? formatIndianNumber(revisionValue) : '-')}
          </span>
        </div>

        {/* Void Box */}
        <div
          style={{
            padding: '6px 8px',
            borderRadius: '8px',
            background: 'rgba(2, 132, 199, 0.06)',
            border: '1px solid rgba(2, 132, 199, 0.22)',
            display: 'flex',
            flexDirection: 'column',
            gap: '2px'
          }}
        >
          <span
            style={{
              fontSize: '10px',
              fontWeight: 700,
              color: '#0284C7',
              textTransform: 'uppercase',
              letterSpacing: '0.4px'
            }}
          >
            Void
          </span>
          <span
            style={{
              fontSize: '12px',
              fontWeight: 800,
              color: 'var(--text-primary)',
              fontFamily: 'var(--font-mono)'
            }}
          >
            {isHold && !hasHoldData ? '0' : (voidValue !== null && voidValue !== undefined ? formatIndianNumber(voidValue) : '-')}
          </span>
        </div>

        {/* Deleted Box */}
        <div
          style={{
            padding: '6px 8px',
            borderRadius: '8px',
            background: 'rgba(239, 68, 68, 0.06)',
            border: '1px solid rgba(239, 68, 68, 0.22)',
            display: 'flex',
            flexDirection: 'column',
            gap: '2px'
          }}
        >
          <span
            style={{
              fontSize: '10px',
              fontWeight: 700,
              color: '#EF4444',
              textTransform: 'uppercase',
              letterSpacing: '0.4px'
            }}
          >
            Deleted
          </span>
          <span
            style={{
              fontSize: '12px',
              fontWeight: 800,
              color: 'var(--text-primary)',
              fontFamily: 'var(--font-mono)'
            }}
          >
            {isHold && !hasHoldData ? '0' : (deletedValue !== null && deletedValue !== undefined ? formatIndianNumber(deletedValue) : '-')}
          </span>
        </div>
      </div>
    </div>
  );
}

// Balance Donut Card Component following the companion layout (Balance-only metrics)
function BalanceDonutCard({
  title,
  subtitle,
  accentColor,
  bgTint,
  borderTint,
  remainingColor,
  balancePct,
  isScopeAvailable,
  isInchDia,
  totalBalanceValue,
  agBalanceValue,
  ugBalanceValue,
}) {
  const cardRef = useRef(null);
  const isAvailable = totalBalanceValue !== null && totalBalanceValue !== undefined && totalBalanceValue !== '-';
  const isNumericBalance = balancePct !== null && balancePct !== undefined && balancePct !== '-' && !isNaN(Number(balancePct));
  const effectiveBalancePct = isNumericBalance ? Math.max(0, Math.min(100, Number(balancePct))) : null;
  const effectiveTotalBalance = totalBalanceValue;
  const effectiveAgBalance = agBalanceValue;
  const effectiveUgBalance = ugBalanceValue;

  return (
    <div
      ref={cardRef}
      style={{
        position: 'relative',
        background: 'var(--bg-card, #FFFFFF)',
        borderRadius: '16px',
        border: `1px solid ${borderTint}`,
        boxShadow: 'var(--shadow-card)',
        padding: '18px 16px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'flex-start',
        gap: '12px',
        transition: 'transform 0.2s ease, box-shadow 0.2s ease, border-color 0.2s ease',
        cursor: 'default'
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.boxShadow = '0 6px 18px rgba(0, 0, 0, 0.08)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.boxShadow = 'var(--shadow-card)';
      }}
    >
      {/* Top Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span
            style={{
              width: '10px',
              height: '10px',
              borderRadius: '50%',
              backgroundColor: accentColor,
              boxShadow: `0 0 8px ${accentColor}`
            }}
          />
          <h4
            style={{
              margin: 0,
              fontSize: '15px',
              fontWeight: 800,
              color: 'var(--text-primary)',
              letterSpacing: '0.3px',
              textTransform: 'uppercase'
            }}
          >
            {title}
          </h4>

        </div>
        <span
          style={{
            fontSize: '11px',
            fontWeight: 700,
            padding: '3px 8px',
            borderRadius: '6px',
            background: bgTint,
            color: accentColor,
            border: `1px solid ${borderTint}`
          }}
        >
          {isAvailable && isScopeAvailable && effectiveBalancePct !== null
            ? formatPercentage(effectiveBalancePct, { decimals: 1 })
            : 'No Scope'}
        </span>
      </div>

      {/* Balance Donut Chart: Remaining / Balance % */}
      <div style={{ margin: '2px 0 6px 0' }}>
        <ActivityDonutChart
          progressPct={isAvailable && isScopeAvailable && effectiveBalancePct !== null ? effectiveBalancePct : 0}
          accentColor={accentColor}
          remainingColor={remainingColor}
          size={145}
          strokeWidth={13}
          sublabel="REMAINING"
          centerText={isAvailable && isScopeAvailable && effectiveBalancePct !== null ? formatPercentage(effectiveBalancePct, { decimals: 1 }) : 'No Scope'}
        />
      </div>

      {/* Primary Metric Box: BALANCE INCHDIA or BALANCE ISO SHEETS */}
      <div
        style={{
          background: 'var(--bg-input, #F8FAFC)',
          borderRadius: '10px',
          padding: '10px 12px',
          border: '1px solid var(--border-color)',
          textAlign: 'center'
        }}
      >
        <div
          style={{
            fontSize: '11px',
            fontWeight: 700,
            color: 'var(--text-muted)',
            textTransform: 'uppercase',
            letterSpacing: '0.5px',
            marginBottom: '3px'
          }}
        >
          {isInchDia ? 'BALANCE INCHDIA' : 'BALANCE ISO SHEETS'}
        </div>
        <div
          style={{
            fontSize: '18px',
            fontWeight: 800,
            color: 'var(--text-primary)',
            fontFamily: 'var(--font-mono)'
          }}
        >
          {isAvailable && effectiveTotalBalance !== null && effectiveTotalBalance !== undefined && effectiveTotalBalance !== '-'
            ? formatIndianNumber(effectiveTotalBalance)
            : '-'}
        </div>
      </div>

      {/* AG / UG Breakdown Row */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '8px',
          padding: '8px 12px',
          borderRadius: '8px',
          background: 'rgba(217, 119, 6, 0.04)',
          border: '1px solid rgba(217, 119, 6, 0.15)',
          fontSize: '11.5px'
        }}
      >
        <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>
          <strong style={{ color: '#0284C7' }}>AG:</strong>{' '}
          {isAvailable && effectiveAgBalance !== null && effectiveAgBalance !== undefined && effectiveAgBalance !== '-'
            ? `${formatIndianNumber(effectiveAgBalance)} ${isInchDia ? 'ID' : 'Sheets'}`
            : '-'}
        </span>
        <span style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>
          <strong style={{ color: '#059669' }}>UG:</strong>{' '}
          {isAvailable && effectiveUgBalance !== null && effectiveUgBalance !== undefined && effectiveUgBalance !== '-'
            ? `${formatIndianNumber(effectiveUgBalance)} ${isInchDia ? 'ID' : 'Sheets'}`
            : '-'}
        </span>
      </div>
    </div>
  );
}

export default function ProjectActivityAnalyticsDashboard({
  projectName,
  activities,
  totalScope,
  lineNumbers,
  manualAgScope,
  manualUgScope,
  manualTotalScope,
  excelAgScope,
  excelUgScope,
  excelTotalScope,
  effectiveAgScope,
  effectiveUgScope,
  effectiveTotalScope,
  effectiveAgIsoScope,
  effectiveUgIsoScope,
  effectiveTotalIsoScope,
  isManualOverride = false,
  theme = 'light'
}) {
  // Clean empty state if no active project is loaded
  if (!projectName || (!activities && !totalScope)) {
    return (
      <div style={{
        background: 'var(--bg-card, #FFFFFF)',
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
          background: 'rgba(6, 182, 212, 0.12)',
          color: '#06B6D4',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          margin: '0 auto 16px'
        }}>
          <Layers size={28} />
        </div>
        <h3 style={{ fontSize: '18px', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 8px 0' }}>
          No Active Project Selected
        </h3>
        <p style={{ fontSize: '13px', color: 'var(--text-muted)', margin: 0, maxWidth: '400px', marginInline: 'auto' }}>
          Select or open a project dashboard to view scope and activity execution analytics.
        </p>
      </div>
    );
  }

  // Single shared local metric state: 'inchdia' (default active) or 'iso_sheets'
  const [selectedMetric, setSelectedMetric] = useState('inchdia');
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  // Section Refs
  const analyticsDashboardRef = useRef(null);
  const scopeAnalyticsRef = useRef(null);
  const lineNumbersRef = useRef(null);
  const pipelineRef = useRef(null);
  const completedActivitiesRef = useRef(null);
  const balanceActivitiesRef = useRef(null);

  // PDF Export Handler: Project Scope Analytics Report (Dynamic InchDia vs ISO Sheets)
  const handleExportScopePdf = async () => {
    if (isExportingPdf) return;
    try {
      setIsExportingPdf(true);
      await exportProjectScopePdf({
        projectName,
        selectedMetric,
        agScope: displayAgScope,
        ugScope: displayUgScope,
        totalScope: displayTotalScope,
        agCompleted: activeAgCompleted,
        ugCompleted: activeUgCompleted,
        totalCompleted: activeOverallCompleted,
        agProgressPct: spoolAgProgressPct,
        ugProgressPct: spoolUgProgressPct,
        overallProgressPct: spoolOverallProgressPct,
        lineNumbers: {
          totalLines,
          agLines,
          ugLines,
          freshLines,
          revisionLines,
          voidLines,
          deletedLines
        },
        pipelineStages,
        activityAnalyticsElement: completedActivitiesRef.current,
        balanceAnalyticsElement: balanceActivitiesRef.current
      });
    } catch (err) {
      console.error('[PDF Export] Failed to export Project Scope Analytics PDF:', err);
    } finally {
      setIsExportingPdf(false);
    }
  };

  // Extract authoritative Line Number statistics (Single Source of Truth: Backend Normal Record Count)
  const lineStats = lineNumbers || totalScope?.line_numbers || totalScope || {};
  const isLineNumberAvailable = lineStats.is_available ?? (
    (lineStats.total_line_count !== undefined && lineStats.total_line_count !== null) ||
    (lineStats.total_lines !== undefined && lineStats.total_lines !== null) ||
    (lineStats.total_unique_lines !== undefined && lineStats.total_unique_lines !== null) ||
    (totalScope?.total_line_count !== undefined && totalScope?.total_line_count !== null) ||
    (totalScope?.total_lines !== undefined && totalScope?.total_lines !== null) ||
    (totalScope?.total_unique_lines !== undefined && totalScope?.total_unique_lines !== null)
  );
  const totalLines = lineStats.total_line_count ?? lineStats.total_lines ?? lineStats.total_unique_lines ?? totalScope?.total_line_count ?? totalScope?.total_lines ?? totalScope?.total_unique_lines ?? null;
  const agLines = lineStats.ag_line_count ?? lineStats.ag_lines ?? lineStats.ag_unique_lines ?? totalScope?.ag_line_count ?? totalScope?.ag_lines ?? totalScope?.ag_unique_lines ?? null;
  const ugLines = lineStats.ug_line_count ?? lineStats.ug_lines ?? lineStats.ug_unique_lines ?? totalScope?.ug_line_count ?? totalScope?.ug_lines ?? totalScope?.ug_unique_lines ?? null;
  const freshLines = lineStats.fresh_line_count ?? lineStats.fresh_lines ?? lineStats.fresh_unique_lines ?? totalScope?.fresh_line_count ?? totalScope?.fresh_lines ?? totalScope?.fresh_unique_lines ?? null;
  const revisionLines = lineStats.revision_line_count ?? lineStats.revision_lines ?? lineStats.revision_unique_lines ?? totalScope?.revision_line_count ?? totalScope?.revision_lines ?? totalScope?.revision_unique_lines ?? null;
  const activeLines = (freshLines !== null || revisionLines !== null)
    ? (Number(freshLines || 0) + Number(revisionLines || 0))
    : null;
  const voidLines = lineStats.void_line_count ?? lineStats.void_lines ?? lineStats.void_unique_lines ?? totalScope?.void_line_count ?? totalScope?.void_lines ?? totalScope?.void_unique_lines ?? null;
  const deletedLines = lineStats.deleted_line_count ?? lineStats.deleted_lines ?? lineStats.deleted_unique_lines ?? totalScope?.deleted_line_count ?? totalScope?.deleted_lines ?? totalScope?.deleted_unique_lines ?? null;

  // Single source of truth scope resolution (Exact match to CpscDashboardTable)
  const hasManualOverride = isManualOverride || (
    (manualAgScope !== null && manualAgScope !== undefined && Number(manualAgScope) >= 0) ||
    (manualUgScope !== null && manualUgScope !== undefined && Number(manualUgScope) >= 0) ||
    (manualTotalScope !== null && manualTotalScope !== undefined && Number(manualTotalScope) > 0)
  );

  const displayAgScope = effectiveAgScope !== undefined && effectiveAgScope !== null
    ? effectiveAgScope
    : (totalScope?.effective_scope?.ag_scope ?? totalScope?.effective_scope?.ag ?? (hasManualOverride ? manualAgScope : (excelAgScope ?? null)));

  const displayUgScope = effectiveUgScope !== undefined && effectiveUgScope !== null
    ? effectiveUgScope
    : (totalScope?.effective_scope?.ug_scope ?? totalScope?.effective_scope?.ug ?? (hasManualOverride ? manualUgScope : (excelUgScope ?? null)));

  let resolvedTotal = effectiveTotalScope !== undefined && effectiveTotalScope !== null
    ? effectiveTotalScope
    : (totalScope?.effective_scope?.total_scope ?? totalScope?.effective_scope?.overall_scope ?? (hasManualOverride ? manualTotalScope : (excelTotalScope ?? null)));

  // Always enforce Overall Scope InchDia = AG Scope InchDia + UG Scope InchDia
  if (displayAgScope !== null && displayUgScope !== null) {
    resolvedTotal = Number(displayAgScope) + Number(displayUgScope);
  } else if (resolvedTotal === null && (displayAgScope !== null || displayUgScope !== null)) {
    resolvedTotal = (Number(displayAgScope) || 0) + (Number(displayUgScope) || 0);
  }

  const displayTotalScope = resolvedTotal;
  const isScopePersisted = displayTotalScope !== null && displayTotalScope !== undefined && Number(displayTotalScope) > 0;

  // Extract AG and UG breakdowns safely for activities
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

    const isAvailable = act ? (act.is_available !== false) : false;
    const agUgList = act?.ag_ug_breakdown || [];
    const ug = agUgList.find(x => String(x.ag_ug || '').toUpperCase() === 'UG') || {
      is_available: isAvailable && Boolean(act?.ag_ug_breakdown?.some(x => x.is_available !== false)),
      fresh: { iso_count: isAvailable ? 0 : null, inchdia: isAvailable ? 0 : null },
      revision: { iso_count: isAvailable ? 0 : null, inchdia: isAvailable ? 0 : null },
      latest_revision_received: { iso_count: isAvailable ? 0 : null, inchdia: isAvailable ? 0 : null },
      void: { iso_count: isAvailable ? 0 : null, inchdia: isAvailable ? 0 : null },
      deleted: { iso_count: isAvailable ? 0 : null, inchdia: isAvailable ? 0 : null },
      void_deleted: { iso_count: isAvailable ? 0 : null, inchdia: isAvailable ? 0 : null },
      total_scope: { iso_count: isAvailable ? 0 : null, inchdia: isAvailable ? 0 : null }
    };

    const ag = agUgList.find(x => String(x.ag_ug || '').toUpperCase() === 'AG') || {
      is_available: isAvailable && Boolean(act?.ag_ug_breakdown?.some(x => x.is_available !== false)),
      fresh: { iso_count: isAvailable ? 0 : null, inchdia: isAvailable ? 0 : null },
      revision: { iso_count: isAvailable ? 0 : null, inchdia: isAvailable ? 0 : null },
      latest_revision_received: { iso_count: isAvailable ? 0 : null, inchdia: isAvailable ? 0 : null },
      void: { iso_count: isAvailable ? 0 : null, inchdia: isAvailable ? 0 : null },
      deleted: { iso_count: isAvailable ? 0 : null, inchdia: isAvailable ? 0 : null },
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
  const holdData = getActivityData('hold_for', ['hold']);

  // Authoritative ISO Sheet Scope Resolution (AG, UG, Total) - strictly from authoritative totalScope, NEVER synthesized from REL activity
  const resolvedAgIsoScope = effectiveAgIsoScope !== undefined && effectiveAgIsoScope !== null
    ? effectiveAgIsoScope
    : (totalScope?.effective_ag_iso_scope !== undefined && totalScope?.effective_ag_iso_scope !== null
      ? totalScope.effective_ag_iso_scope
      : (totalScope?.ag_iso_scope !== undefined && totalScope?.ag_iso_scope !== null
        ? totalScope.ag_iso_scope
        : (totalScope?.excel_ag_iso_scope !== undefined && totalScope?.excel_ag_iso_scope !== null
          ? totalScope.excel_ag_iso_scope
          : null)));

  const resolvedUgIsoScope = effectiveUgIsoScope !== undefined && effectiveUgIsoScope !== null
    ? effectiveUgIsoScope
    : (totalScope?.effective_ug_iso_scope !== undefined && totalScope?.effective_ug_iso_scope !== null
      ? totalScope.effective_ug_iso_scope
      : (totalScope?.ug_iso_scope !== undefined && totalScope?.ug_iso_scope !== null
        ? totalScope.ug_iso_scope
        : (totalScope?.excel_ug_iso_scope !== undefined && totalScope?.excel_ug_iso_scope !== null
          ? totalScope.excel_ug_iso_scope
          : null)));

  let resolvedTotalIsoScope = effectiveTotalIsoScope !== undefined && effectiveTotalIsoScope !== null
    ? effectiveTotalIsoScope
    : (totalScope?.effective_total_iso_scope !== undefined && totalScope?.effective_total_iso_scope !== null
      ? totalScope.effective_total_iso_scope
      : (totalScope?.total_iso_scope !== undefined && totalScope?.total_iso_scope !== null
        ? totalScope.total_iso_scope
        : (totalScope?.excel_total_iso_scope !== undefined && totalScope?.excel_total_iso_scope !== null
          ? totalScope.excel_total_iso_scope
          : null)));

  // Always enforce Overall Scope Sheets = AG Scope Sheets + UG Scope Sheets
  if (resolvedAgIsoScope !== null && resolvedUgIsoScope !== null) {
    resolvedTotalIsoScope = (Number(resolvedAgIsoScope) || 0) + (Number(resolvedUgIsoScope) || 0);
  } else if (resolvedTotalIsoScope === null && (resolvedAgIsoScope !== null || resolvedUgIsoScope !== null)) {
    resolvedTotalIsoScope = (Number(resolvedAgIsoScope) || 0) + (Number(resolvedUgIsoScope) || 0);
  }

  const isIsoScopePersisted = resolvedTotalIsoScope !== null && resolvedTotalIsoScope !== undefined && Number(resolvedTotalIsoScope) > 0;

  // Metric totals helper for each activity
  const getTotals = (actData, isHold = false) => {
    const isAvail = actData.is_available !== false;

    // Categories InchDia (Fresh, Revision, Void, Deleted)
    const freshInch = isAvail ? (actData.raw?.fresh?.inchdia ?? ((actData.ag.fresh?.inchdia || 0) + (actData.ug.fresh?.inchdia || 0))) : null;
    const revisionInch = isAvail ? (actData.raw?.revision?.inchdia ?? ((actData.ag.revision?.inchdia || 0) + (actData.ug.revision?.inchdia || 0))) : null;
    const voidInch = isAvail ? (actData.raw?.void?.inchdia ?? ((actData.ag.void?.inchdia || 0) + (actData.ug.void?.inchdia || 0))) : null;
    const deletedInch = isAvail ? (actData.raw?.deleted?.inchdia ?? ((actData.ag.deleted?.inchdia || 0) + (actData.ug.deleted?.inchdia || 0))) : null;

    // Categories ISO Sheets (Fresh, Revision, Void, Deleted)
    const freshIso = isAvail ? (actData.raw?.fresh?.iso_count ?? ((actData.ag.fresh?.iso_count || 0) + (actData.ug.fresh?.iso_count || 0))) : null;
    const revisionIso = isAvail ? (actData.raw?.revision?.iso_count ?? ((actData.ag.revision?.iso_count || 0) + (actData.ug.revision?.iso_count || 0))) : null;
    const voidIso = isAvail ? (actData.raw?.void?.iso_count ?? ((actData.ag.void?.iso_count || 0) + (actData.ug.void?.iso_count || 0))) : null;
    const deletedIso = isAvail ? (actData.raw?.deleted?.iso_count ?? ((actData.ag.deleted?.iso_count || 0) + (actData.ug.deleted?.iso_count || 0))) : null;

    // AG Category Totals (AG Fresh + AG Revision + AG Void + AG Deleted)
    const agInch = isAvail ? (
      isHold
        ? (actData.raw?.hold_ag_inchdia ?? ((actData.ag.fresh?.inchdia || 0) + (actData.ag.revision?.inchdia || 0) + (actData.ag.void?.inchdia || 0) + (actData.ag.deleted?.inchdia || 0)))
        : (actData.raw?.ag_total?.inchdia ?? (
            (actData.ag.total?.inchdia !== undefined && actData.ag.total?.inchdia !== null)
              ? actData.ag.total.inchdia
              : ((actData.ag.total_scope?.inchdia !== undefined && actData.ag.total_scope?.inchdia !== null)
                ? actData.ag.total_scope.inchdia
                : ((actData.ag.fresh?.inchdia || 0) + (actData.ag.revision?.inchdia || 0) + (actData.ag.void?.inchdia || 0) + (actData.ag.deleted?.inchdia || 0)))
          ))
    ) : null;

    const agIso = isAvail ? (
      isHold
        ? (actData.raw?.hold_ag_iso ?? ((actData.ag.fresh?.iso_count || 0) + (actData.ag.revision?.iso_count || 0) + (actData.ag.void?.iso_count || 0) + (actData.ag.deleted?.iso_count || 0)))
        : (actData.raw?.ag_total?.iso_count ?? (
            (actData.ag.total?.iso_count !== undefined && actData.ag.total?.iso_count !== null)
              ? actData.ag.total.iso_count
              : ((actData.ag.total_scope?.iso_count !== undefined && actData.ag.total_scope?.iso_count !== null)
                ? actData.ag.total_scope.iso_count
                : ((actData.ag.fresh?.iso_count || 0) + (actData.ag.revision?.iso_count || 0) + (actData.ag.void?.iso_count || 0) + (actData.ag.deleted?.iso_count || 0)))
          ))
    ) : null;

    // UG Category Totals (UG Fresh + UG Revision + UG Void + UG Deleted)
    const ugInch = isAvail ? (
      isHold
        ? (actData.raw?.hold_ug_inchdia ?? ((actData.ug.fresh?.inchdia || 0) + (actData.ug.revision?.inchdia || 0) + (actData.ug.void?.inchdia || 0) + (actData.ug.deleted?.inchdia || 0)))
        : (actData.raw?.ug_total?.inchdia ?? (
            (actData.ug.total?.inchdia !== undefined && actData.ug.total?.inchdia !== null)
              ? actData.ug.total.inchdia
              : ((actData.ug.total_scope?.inchdia !== undefined && actData.ug.total_scope?.inchdia !== null)
                ? actData.ug.total_scope.inchdia
                : ((actData.ug.fresh?.inchdia || 0) + (actData.ug.revision?.inchdia || 0) + (actData.ug.void?.inchdia || 0) + (actData.ug.deleted?.inchdia || 0)))
          ))
    ) : null;

    const ugIso = isAvail ? (
      isHold
        ? (actData.raw?.hold_ug_iso ?? ((actData.ug.fresh?.iso_count || 0) + (actData.ug.revision?.iso_count || 0) + (actData.ug.void?.iso_count || 0) + (actData.ug.deleted?.iso_count || 0)))
        : (actData.raw?.ug_total?.iso_count ?? (
            (actData.ug.total?.iso_count !== undefined && actData.ug.total?.iso_count !== null)
              ? actData.ug.total.iso_count
              : ((actData.ug.total_scope?.iso_count !== undefined && actData.ug.total_scope?.iso_count !== null)
                ? actData.ug.total_scope.iso_count
                : ((actData.ug.fresh?.iso_count || 0) + (actData.ug.revision?.iso_count || 0) + (actData.ug.void?.iso_count || 0) + (actData.ug.deleted?.iso_count || 0)))
          ))
    ) : null;

    // Overall Activity Total = Fresh + Revision + Void + Deleted = AG Total + UG Total
    const totalInch = isAvail ? (
      isHold
        ? (actData.raw?.hold_total_inchdia ?? ((agInch !== null || ugInch !== null) ? ((agInch || 0) + (ugInch || 0)) : null))
        : (actData.raw?.total?.inchdia ?? (
            actData.raw?.total_scope?.inchdia ?? (
              (agInch !== null || ugInch !== null) ? ((agInch || 0) + (ugInch || 0)) : null
            )
          ))
    ) : null;

    const totalIso = isAvail ? (
      isHold
        ? (actData.raw?.hold_total_iso ?? ((agIso !== null || ugIso !== null) ? ((agIso || 0) + (ugIso || 0)) : null))
        : (actData.raw?.total?.iso_count ?? (
            actData.raw?.total_scope?.iso_count ?? (
              (agIso !== null || ugIso !== null) ? ((agIso || 0) + (ugIso || 0)) : null
            )
          ))
    ) : null;

    // Authoritative Completed fabrications (latest_revision_received / Fresh + Revision)
    const completedAgInch = isAvail
      ? (actData.raw?.ag_completed?.inchdia ?? ((actData.ag.fresh?.inchdia || 0) + (actData.ag.revision?.inchdia || 0)))
      : null;
    const completedUgInch = isAvail
      ? (actData.raw?.ug_completed?.inchdia ?? ((actData.ug.fresh?.inchdia || 0) + (actData.ug.revision?.inchdia || 0)))
      : null;
    const completedTotalInch = isAvail && (completedAgInch !== null || completedUgInch !== null)
      ? ((completedAgInch || 0) + (completedUgInch || 0))
      : (actData.raw?.progress_completed_value?.inchdia ?? null);

    const completedAgIso = isAvail
      ? (actData.raw?.ag_completed?.iso_sheets ?? ((actData.ag.fresh?.iso_count || 0) + (actData.ag.revision?.iso_count || 0)))
      : null;
    const completedUgIso = isAvail
      ? (actData.raw?.ug_completed?.iso_sheets ?? ((actData.ug.fresh?.iso_count || 0) + (actData.ug.revision?.iso_count || 0)))
      : null;
    const completedTotalIso = isAvail && (completedAgIso !== null || completedUgIso !== null)
      ? ((completedAgIso || 0) + (completedUgIso || 0))
      : (actData.raw?.progress_completed_value?.iso_sheets ?? null);

    // Approved Progress % based on authoritative completed fabrication dataset
    let progressPct = '-';
    if (actData.raw?.progress?.percentage !== undefined && actData.raw?.progress?.percentage !== null) {
      progressPct = Number(actData.raw.progress.percentage).toFixed(1);
    } else if (actData.raw?.progress_pct !== undefined && actData.raw?.progress_pct !== null) {
      progressPct = Number(actData.raw.progress_pct).toFixed(1);
    } else if (actData.raw?.progress_percent !== undefined && actData.raw?.progress_percent !== null) {
      progressPct = Number(actData.raw.progress_percent).toFixed(1);
    } else if (isScopePersisted && displayTotalScope > 0 && completedTotalInch !== null && completedTotalInch >= 0) {
      const raw = (completedTotalInch / Number(displayTotalScope)) * 100.0;
      progressPct = Math.min(raw, 100.0).toFixed(1);
    }

    let isoProgressPct = '-';
    if (actData.raw?.progress?.iso_percentage !== undefined && actData.raw?.progress?.iso_percentage !== null) {
      isoProgressPct = Number(actData.raw.progress.iso_percentage).toFixed(1);
    } else if (actData.raw?.iso_progress_pct !== undefined && actData.raw?.iso_progress_pct !== null) {
      isoProgressPct = Number(actData.raw.iso_progress_pct).toFixed(1);
    } else if (actData.raw?.iso_progress_percent !== undefined && actData.raw?.iso_progress_percent !== null) {
      isoProgressPct = Number(actData.raw.iso_progress_percent).toFixed(1);
    } else if (isIsoScopePersisted && resolvedTotalIsoScope > 0 && completedTotalIso !== null && completedTotalIso >= 0) {
      const raw = (completedTotalIso / Number(resolvedTotalIsoScope)) * 100.0;
      isoProgressPct = Math.min(raw, 100.0).toFixed(1);
    }

    // Synchronized Activity Analytics <-> Balance Activity Analytics Calculation:
    // Completed % + Balance % = 100%
    // IF Completion % >= 100 (or Completed >= Total Scope):
    //   Balance Count = 0, Balance % = 0.0, AG Balance = 0, UG Balance = 0
    // ELSE (0 <= Completion % < 100):
    //   Balance Count = Total Count - Completed Count
    //   Balance % = 100 - Completed %
    // IF No Scope: both Activity and Balance return '-' / null ("No Scope")
    let balanceInch = null;
    let agBalanceInch = null;
    let ugBalanceInch = null;
    let balancePct = '-';

    if (!isScopePersisted) {
      progressPct = '-';
    } else if (isAvail) {
      const totalScopeNumVal = Number(displayTotalScope);
      const completedNumVal = completedTotalInch !== null ? Number(completedTotalInch) : 0;
      const computedPct = (totalScopeNumVal > 0 && completedTotalInch !== null)
        ? Math.min(Math.max((completedNumVal / totalScopeNumVal) * 100.0, 0), 100.0)
        : (progressPct !== '-' && !isNaN(Number(progressPct)) ? Math.min(Math.max(Number(progressPct), 0), 100.0) : 0);
      const completedPctRounded = Number(
        (progressPct !== '-' && !isNaN(Number(progressPct))
          ? Math.min(Math.max(Number(progressPct), 0), 100.0)
          : computedPct
        ).toFixed(1)
      );

      if (completedPctRounded >= 100 || (totalScopeNumVal > 0 && completedTotalInch !== null && completedNumVal >= totalScopeNumVal)) {
        progressPct = '100';
        balanceInch = 0;
        agBalanceInch = 0;
        ugBalanceInch = 0;
        balancePct = '0';
      } else {
        progressPct = formatPercentage(completedPctRounded, { decimals: 1, includeSymbol: false });
        balanceInch = Math.max(totalScopeNumVal - completedNumVal, 0);
        balancePct = formatPercentage(Math.max(0, 100 - completedPctRounded), { decimals: 1, includeSymbol: false });
        if (displayAgScope !== null && completedAgInch !== null) {
          agBalanceInch = (Number(displayAgScope) > 0 && Number(completedAgInch) >= Number(displayAgScope))
            ? 0
            : Math.max(Number(displayAgScope) - Number(completedAgInch), 0);
        } else if (displayAgScope !== null) {
          agBalanceInch = Math.max(Number(displayAgScope), 0);
        }
        if (displayUgScope !== null && completedUgInch !== null) {
          ugBalanceInch = (Number(displayUgScope) > 0 && Number(completedUgInch) >= Number(displayUgScope))
            ? 0
            : Math.max(Number(displayUgScope) - Number(completedUgInch), 0);
        } else if (displayUgScope !== null) {
          ugBalanceInch = Math.max(Number(displayUgScope), 0);
        }
      }
    }

    // ISO Sheets Balance (Strictly synchronized with ISO Activity Analytics)
    let balanceIso = null;
    let agBalanceIso = null;
    let ugBalanceIso = null;
    let isoBalancePct = '-';

    if (!isIsoScopePersisted) {
      isoProgressPct = '-';
    } else if (isAvail) {
      const totalIsoNumVal = Number(resolvedTotalIsoScope);
      const completedIsoNumVal = completedTotalIso !== null ? Number(completedTotalIso) : 0;
      const computedIsoPct = (totalIsoNumVal > 0 && completedTotalIso !== null)
        ? Math.min(Math.max((completedIsoNumVal / totalIsoNumVal) * 100.0, 0), 100.0)
        : (isoProgressPct !== '-' && !isNaN(Number(isoProgressPct)) ? Math.min(Math.max(Number(isoProgressPct), 0), 100.0) : 0);
      const completedIsoPctRounded = Number(
        (isoProgressPct !== '-' && !isNaN(Number(isoProgressPct))
          ? Math.min(Math.max(Number(isoProgressPct), 0), 100.0)
          : computedIsoPct
        ).toFixed(1)
      );

      if (completedIsoPctRounded >= 100 || (totalIsoNumVal > 0 && completedTotalIso !== null && completedIsoNumVal >= totalIsoNumVal)) {
        isoProgressPct = '100';
        balanceIso = 0;
        agBalanceIso = 0;
        ugBalanceIso = 0;
        isoBalancePct = '0';
      } else {
        isoProgressPct = formatPercentage(completedIsoPctRounded, { decimals: 1, includeSymbol: false });
        balanceIso = Math.max(totalIsoNumVal - completedIsoNumVal, 0);
        isoBalancePct = formatPercentage(Math.max(0, 100 - completedIsoPctRounded), { decimals: 1, includeSymbol: false });
        if (resolvedAgIsoScope !== null && completedAgIso !== null) {
          agBalanceIso = (Number(resolvedAgIsoScope) > 0 && Number(completedAgIso) >= Number(resolvedAgIsoScope))
            ? 0
            : Math.max(Number(resolvedAgIsoScope) - Number(completedAgIso), 0);
        } else if (resolvedAgIsoScope !== null) {
          agBalanceIso = Math.max(Number(resolvedAgIsoScope), 0);
        }
        if (resolvedUgIsoScope !== null && completedUgIso !== null) {
          ugBalanceIso = (Number(resolvedUgIsoScope) > 0 && Number(completedUgIso) >= Number(resolvedUgIsoScope))
            ? 0
            : Math.max(Number(resolvedUgIsoScope) - Number(completedUgIso), 0);
        } else if (resolvedUgIsoScope !== null) {
          ugBalanceIso = Math.max(Number(resolvedUgIsoScope), 0);
        }
      }
    }

    // Reconciliation & validation check for HOLD FOR card (Requirements 10 & 11)
    let finalFreshInch = freshInch;
    let finalRevisionInch = revisionInch;
    let finalVoidInch = voidInch;
    let finalDeletedInch = deletedInch;
    let finalTotalInch = totalInch;
    let finalAgInch = agInch;
    let finalUgInch = ugInch;

    let finalFreshIso = freshIso;
    let finalRevisionIso = revisionIso;
    let finalVoidIso = voidIso;
    let finalDeletedIso = deletedIso;
    let finalTotalIso = totalIso;
    let finalAgIso = agIso;
    let finalUgIso = ugIso;

    if (isHold && isAvail) {
      // 1. Mutually Exclusive Category-Wise Values (Fresh, Revision, Void, Deleted)
      finalFreshInch = isAvail ? (actData.raw?.fresh?.inchdia ?? ((actData.ag.fresh?.inchdia || 0) + (actData.ug.fresh?.inchdia || 0))) : null;
      finalRevisionInch = isAvail ? (actData.raw?.revision?.inchdia ?? ((actData.ag.revision?.inchdia || 0) + (actData.ug.revision?.inchdia || 0))) : null;
      finalVoidInch = isAvail ? (actData.raw?.void?.inchdia ?? ((actData.ag.void?.inchdia || 0) + (actData.ug.void?.inchdia || 0))) : null;
      finalDeletedInch = isAvail ? (actData.raw?.deleted?.inchdia ?? ((actData.ag.deleted?.inchdia || 0) + (actData.ug.deleted?.inchdia || 0))) : null;

      finalFreshIso = isAvail ? (actData.raw?.fresh?.iso_count ?? ((actData.ag.fresh?.iso_count || 0) + (actData.ug.fresh?.iso_count || 0))) : null;
      finalRevisionIso = isAvail ? (actData.raw?.revision?.iso_count ?? ((actData.ag.revision?.iso_count || 0) + (actData.ug.revision?.iso_count || 0))) : null;
      finalVoidIso = isAvail ? (actData.raw?.void?.iso_count ?? ((actData.ag.void?.iso_count || 0) + (actData.ug.void?.iso_count || 0))) : null;
      finalDeletedIso = isAvail ? (actData.raw?.deleted?.iso_count ?? ((actData.ag.deleted?.iso_count || 0) + (actData.ug.deleted?.iso_count || 0))) : null;

      // 2. Authoritative HOLD FOR totals: Fresh + Revision + Void + Deleted
      const agFreshInch = Number(actData.ag?.fresh?.inchdia) || 0;
      const agRevInch = Number(actData.ag?.revision?.inchdia) || 0;
      const agVoidInch = Number(actData.ag?.void?.inchdia) || 0;
      const agDelInch = Number(actData.ag?.deleted?.inchdia) || 0;

      const ugFreshInch = Number(actData.ug?.fresh?.inchdia) || 0;
      const ugRevInch = Number(actData.ug?.revision?.inchdia) || 0;
      const ugVoidInch = Number(actData.ug?.void?.inchdia) || 0;
      const ugDelInch = Number(actData.ug?.deleted?.inchdia) || 0;

      finalAgInch = actData.raw?.hold_ag_inchdia ?? (agFreshInch + agRevInch + agVoidInch + agDelInch);
      finalUgInch = actData.raw?.hold_ug_inchdia ?? (ugFreshInch + ugRevInch + ugVoidInch + ugDelInch);
      finalTotalInch = actData.raw?.hold_total_inchdia ?? (finalAgInch + finalUgInch);

      const agFreshIso = Number(actData.ag?.fresh?.iso_count) || 0;
      const agRevIso = Number(actData.ag?.revision?.iso_count) || 0;
      const agVoidIso = Number(actData.ag?.void?.iso_count) || 0;
      const agDelIso = Number(actData.ag?.deleted?.iso_count) || 0;

      const ugFreshIso = Number(actData.ug?.fresh?.iso_count) || 0;
      const ugRevIso = Number(actData.ug?.revision?.iso_count) || 0;
      const ugVoidIso = Number(actData.ug?.void?.iso_count) || 0;
      const ugDelIso = Number(actData.ug?.deleted?.iso_count) || 0;

      finalAgIso = actData.raw?.hold_ag_iso ?? (agFreshIso + agRevIso + agVoidIso + agDelIso);
      finalUgIso = actData.raw?.hold_ug_iso ?? (ugFreshIso + ugRevIso + ugVoidIso + ugDelIso);
      finalTotalIso = actData.raw?.hold_total_iso ?? (finalAgIso + finalUgIso);

      // 3. Validation & Reconciliation:
      // totalHoldInchDia = freshInchDia + revisionInchDia + voidInchDia + deletedInchDia
      // totalHoldIsoSheets = freshIsoSheets + revisionIsoSheets + voidIsoSheets + deletedIsoSheets
      const expectedTotalInch = (Number(finalFreshInch) || 0) + (Number(finalRevisionInch) || 0) + (Number(finalVoidInch) || 0) + (Number(finalDeletedInch) || 0);
      if (Math.abs(Number(finalTotalInch) - expectedTotalInch) > 0.01) {
        finalTotalInch = expectedTotalInch;
      }
      const expectedTotalIso = (Number(finalFreshIso) || 0) + (Number(finalRevisionIso) || 0) + (Number(finalVoidIso) || 0) + (Number(finalDeletedIso) || 0);
      if (Math.abs(Number(finalTotalIso) - expectedTotalIso) > 0.01) {
        finalTotalIso = expectedTotalIso;
      }
    }

    return {
      ugInch: isHold ? finalUgInch : ugInch,
      agInch: isHold ? finalAgInch : agInch,
      totalInch: isHold ? finalTotalInch : totalInch,
      ugIso: isHold ? finalUgIso : ugIso,
      agIso: isHold ? finalAgIso : agIso,
      totalIso: isHold ? finalTotalIso : totalIso,
      freshInch: isHold ? finalFreshInch : freshInch,
      revisionInch: isHold ? finalRevisionInch : revisionInch,
      voidInch: isHold ? finalVoidInch : voidInch,
      deletedInch: isHold ? finalDeletedInch : deletedInch,
      freshIso: isHold ? finalFreshIso : freshIso,
      revisionIso: isHold ? finalRevisionIso : revisionIso,
      voidIso: isHold ? finalVoidIso : voidIso,
      deletedIso: isHold ? finalDeletedIso : deletedIso,
      completedAgInch,
      completedUgInch,
      completedTotalInch,
      completedAgIso,
      completedUgIso,
      completedTotalIso,
      progressPct,
      isoProgressPct,
      balanceInch,
      agBalanceInch,
      ugBalanceInch,
      balanceIso,
      agBalanceIso,
      ugBalanceIso,
      balancePct,
      isoBalancePct,
      isAvailable: isAvail
    };
  };

  const relTotals = getTotals(relData);
  const fmrTotals = getTotals(fmrData);
  const spoolTotals = getTotals(spoolgenData);
  const checkingTotals = getTotals(checkingData);
  const ealpsTotals = getTotals(ealpsData);
  const issuedTotals = getTotals(issuedData);
  const holdTotals = getTotals(holdData, true);

  // Selected metric controls activity & completed values, NEVER Project Scope (Requirements 1-9)
  const isInchDia = selectedMetric === 'inchdia';
  const completedUnitSuffix = isInchDia ? ' ID' : ' Sheets';

  const agScopeNum = Number(displayAgScope || 0);
  const ugScopeNum = Number(displayUgScope || 0);
  const totalScopeNum = Number(displayTotalScope || 0);

  const agIsoScopeNum = Number(resolvedAgIsoScope || 0);
  const ugIsoScopeNum = Number(resolvedUgIsoScope || 0);
  const totalIsoScopeNum = Number(resolvedTotalIsoScope || 0);
  const isActiveScopePersisted = isInchDia ? isScopePersisted : isIsoScopePersisted;

  // Authoritative Completed fabrications (switches based on selectedMetric)
  // Both InchDia and No. of ISO Sheets modes directly reuse the exact SPOOLING ISO pipeline values
  // Includes all four line/status categories: Fresh + Revision + Void + Deleted
  const activeAgCompleted = isInchDia ? spoolTotals.agInch : spoolTotals.agIso;
  const activeUgCompleted = isInchDia ? spoolTotals.ugInch : spoolTotals.ugIso;
  const activeOverallCompleted = isInchDia
    ? ((spoolTotals.agInch !== null || spoolTotals.ugInch !== null)
        ? ((Number(spoolTotals.agInch) || 0) + (Number(spoolTotals.ugInch) || 0))
        : spoolTotals.totalInch)
    : ((spoolTotals.agIso !== null || spoolTotals.ugIso !== null)
        ? ((Number(spoolTotals.agIso) || 0) + (Number(spoolTotals.ugIso) || 0))
        : spoolTotals.totalIso);

  // Spooling completed execution progress (for PDF report export to remain strictly unchanged)
  const calcSpoolProgress = (completed, scope) => {
    const scopeVal = Number(scope);
    const completedVal = Number(completed);
    if (!scope || isNaN(scopeVal) || scopeVal <= 0) {
      return '0';
    }
    if (completed === null || completed === undefined || isNaN(completedVal) || completedVal <= 0) {
      return '0';
    }
    const rawPct = (completedVal / scopeVal) * 100.0;
    const cappedPct = Math.min(rawPct, 100.0);
    return formatPercentage(cappedPct, { decimals: 1, includeSymbol: false });
  };

  const spoolAgProgressPct = calcSpoolProgress(activeAgCompleted, displayAgScope);
  const spoolUgProgressPct = calcSpoolProgress(activeUgCompleted, displayUgScope);
  const spoolOverallProgressPct = calcSpoolProgress(activeOverallCompleted, displayTotalScope);

  // Scope Distribution Percentage Logic (AG vs UG contribution to Overall Total Scope)
  // For BOTH InchDia and No. of ISO Sheets:
  // AG % = (AG Scope / Overall Scope) * 100
  // UG % = (UG Scope / Overall Scope) * 100
  // Overall % = 100% (or 0% if total scope is 0)
  // AG % + UG % = 100%
  const calcScopeDistribution = (agScope, ugScope) => {
    const ag = Number(agScope) || 0;
    const ug = Number(ugScope) || 0;
    const total = ag + ug;

    if (total <= 0) {
      return {
        agPct: '0',
        ugPct: '0',
        overallPct: '0'
      };
    }

    const agRatio = ag / total;
    let agRounded = Math.round(agRatio * 1000) / 10;
    let ugRounded = Math.round((100.0 - agRounded) * 10) / 10;

    if (agRounded < 0) agRounded = 0;
    if (agRounded > 100) agRounded = 100;
    if (ugRounded < 0) ugRounded = 0;
    if (ugRounded > 100) ugRounded = 100;

    const formatPct = (num) => (num % 1 === 0 ? String(num) : num.toFixed(1));

    return {
      agPct: formatPct(agRounded),
      ugPct: formatPct(ugRounded),
      overallPct: '100'
    };
  };

  const scopeDistribution = calcScopeDistribution(displayAgScope, displayUgScope);
  const agProgressPct = scopeDistribution.agPct;
  const ugProgressPct = scopeDistribution.ugPct;
  const overallProgressPct = scopeDistribution.overallPct;

  // Activity Execution Pipeline definition (Always shows all 7 stages with AG/UG breakdown)
  // Stage 0: SCOPE dynamically follows selectedMetric (InchDia ID vs No. of ISO Sheets)
  const pipelineStages = [
    {
      name: 'Overall Scope',
      shortName: 'SCOPE',
      value: isInchDia
        ? (isScopePersisted && displayTotalScope !== null && displayTotalScope !== undefined
            ? `${formatIndianNumber(displayTotalScope)} ID`
            : '-')
        : (displayTotalScope !== null && displayTotalScope !== undefined && Number(displayTotalScope) > 0
            ? formatIndianNumber(displayTotalScope)
            : '-'),
      pct: (isInchDia ? isScopePersisted : (displayTotalScope !== null && Number(displayTotalScope) > 0)) ? '100%' : '-',
      color: '#D97706',
      isBase: true,
      agValue: isInchDia
        ? (displayAgScope !== null && displayAgScope !== undefined
            ? `${formatIndianNumber(displayAgScope)} ID`
            : '-')
        : (displayAgScope !== null && displayAgScope !== undefined
            ? formatIndianNumber(displayAgScope)
            : '-'),
      ugValue: isInchDia
        ? (displayUgScope !== null && displayUgScope !== undefined
            ? `${formatIndianNumber(displayUgScope)} ID`
            : '-')
        : (displayUgScope !== null && displayUgScope !== undefined
            ? formatIndianNumber(displayUgScope)
            : '-')
    },
    {
      name: 'Engg Released',
      shortName: 'ENGG RELEASED ISO',
      value: isInchDia
        ? (relTotals.totalInch !== null ? `${formatIndianNumber(relTotals.totalInch)} ID` : '-')
        : (relTotals.totalIso !== null ? `${formatIndianNumber(relTotals.totalIso)} Sheets` : '-'),
      pct: isInchDia
        ? (relTotals.progressPct !== '-' ? `${relTotals.progressPct}%` : '-')
        : (relTotals.isoProgressPct !== '-' ? `${relTotals.isoProgressPct}%` : '-'),
      color: '#3B82F6',
      agValue: isInchDia
        ? (relTotals.agInch !== null ? `${formatIndianNumber(relTotals.agInch)} ID` : '-')
        : (relTotals.agIso !== null ? `${formatIndianNumber(relTotals.agIso)} Sheets` : '-'),
      ugValue: isInchDia
        ? (relTotals.ugInch !== null ? `${formatIndianNumber(relTotals.ugInch)} ID` : '-')
        : (relTotals.ugIso !== null ? `${formatIndianNumber(relTotals.ugIso)} Sheets` : '-')
    },
    {
      name: 'Field Markup',
      shortName: 'FIELD MARKUP',
      value: isInchDia
        ? (fmrTotals.totalInch !== null ? `${formatIndianNumber(fmrTotals.totalInch)} ID` : '-')
        : (fmrTotals.totalIso !== null ? `${formatIndianNumber(fmrTotals.totalIso)} Sheets` : '-'),
      pct: isInchDia
        ? (fmrTotals.progressPct !== '-' ? `${fmrTotals.progressPct}%` : '-')
        : (fmrTotals.isoProgressPct !== '-' ? `${fmrTotals.isoProgressPct}%` : '-'),
      color: '#F97316',
      agValue: isInchDia
        ? (fmrTotals.agInch !== null ? `${formatIndianNumber(fmrTotals.agInch)} ID` : '-')
        : (fmrTotals.agIso !== null ? `${formatIndianNumber(fmrTotals.agIso)} Sheets` : '-'),
      ugValue: isInchDia
        ? (fmrTotals.ugInch !== null ? `${formatIndianNumber(fmrTotals.ugInch)} ID` : '-')
        : (fmrTotals.ugIso !== null ? `${formatIndianNumber(fmrTotals.ugIso)} Sheets` : '-')
    },
    {
      name: 'Spooling',
      shortName: 'SPOOLING ISO',
      value: isInchDia
        ? (spoolTotals.totalInch !== null ? `${formatIndianNumber(spoolTotals.totalInch)} ID` : '-')
        : (spoolTotals.totalIso !== null ? `${formatIndianNumber(spoolTotals.totalIso)} Sheets` : '-'),
      pct: isInchDia
        ? (spoolTotals.progressPct !== '-' ? `${spoolTotals.progressPct}%` : '-')
        : (spoolTotals.isoProgressPct !== '-' ? `${spoolTotals.isoProgressPct}%` : '-'),
      color: '#06B6D4',
      agValue: isInchDia
        ? (spoolTotals.agInch !== null ? `${formatIndianNumber(spoolTotals.agInch)} ID` : '-')
        : (spoolTotals.agIso !== null ? `${formatIndianNumber(spoolTotals.agIso)} Sheets` : '-'),
      ugValue: isInchDia
        ? (spoolTotals.ugInch !== null ? `${formatIndianNumber(spoolTotals.ugInch)} ID` : '-')
        : (spoolTotals.ugIso !== null ? `${formatIndianNumber(spoolTotals.ugIso)} Sheets` : '-')
    },
    {
      name: 'Checking',
      shortName: 'CHECKING ISO',
      value: isInchDia
        ? (checkingTotals.totalInch !== null ? `${formatIndianNumber(checkingTotals.totalInch)} ID` : '-')
        : (checkingTotals.totalIso !== null ? `${formatIndianNumber(checkingTotals.totalIso)} Sheets` : '-'),
      pct: isInchDia
        ? (checkingTotals.progressPct !== '-' ? `${checkingTotals.progressPct}%` : '-')
        : (checkingTotals.isoProgressPct !== '-' ? `${checkingTotals.isoProgressPct}%` : '-'),
      color: '#8B5CF6',
      agValue: isInchDia
        ? (checkingTotals.agInch !== null ? `${formatIndianNumber(checkingTotals.agInch)} ID` : '-')
        : (checkingTotals.agIso !== null ? `${formatIndianNumber(checkingTotals.agIso)} Sheets` : '-'),
      ugValue: isInchDia
        ? (checkingTotals.ugInch !== null ? `${formatIndianNumber(checkingTotals.ugInch)} ID` : '-')
        : (checkingTotals.ugIso !== null ? `${formatIndianNumber(checkingTotals.ugIso)} Sheets` : '-')
    },
    {
      name: 'eALPS Upload',
      shortName: 'eALPS UPLOADING',
      value: isInchDia
        ? (ealpsTotals.totalInch !== null ? `${formatIndianNumber(ealpsTotals.totalInch)} ID` : '-')
        : (ealpsTotals.totalIso !== null ? `${formatIndianNumber(ealpsTotals.totalIso)} Sheets` : '-'),
      pct: isInchDia
        ? (ealpsTotals.progressPct !== '-' ? `${ealpsTotals.progressPct}%` : '-')
        : (ealpsTotals.isoProgressPct !== '-' ? `${ealpsTotals.isoProgressPct}%` : '-'),
      color: '#0284C7',
      agValue: isInchDia
        ? (ealpsTotals.agInch !== null ? `${formatIndianNumber(ealpsTotals.agInch)} ID` : '-')
        : (ealpsTotals.agIso !== null ? `${formatIndianNumber(ealpsTotals.agIso)} Sheets` : '-'),
      ugValue: isInchDia
        ? (ealpsTotals.ugInch !== null ? `${formatIndianNumber(ealpsTotals.ugInch)} ID` : '-')
        : (ealpsTotals.ugIso !== null ? `${formatIndianNumber(ealpsTotals.ugIso)} Sheets` : '-')
    },
    {
      name: 'ISO Issued',
      shortName: 'SPOOLGEN ISO',
      value: isInchDia
        ? (issuedTotals.totalInch !== null ? `${formatIndianNumber(issuedTotals.totalInch)} ID` : '-')
        : (issuedTotals.totalIso !== null ? `${formatIndianNumber(issuedTotals.totalIso)} Sheets` : '-'),
      pct: isInchDia
        ? (issuedTotals.progressPct !== '-' ? `${issuedTotals.progressPct}%` : '-')
        : (issuedTotals.isoProgressPct !== '-' ? `${issuedTotals.isoProgressPct}%` : '-'),
      color: '#EC4899',
      agValue: isInchDia
        ? (issuedTotals.agInch !== null ? `${formatIndianNumber(issuedTotals.agInch)} ID` : '-')
        : (issuedTotals.agIso !== null ? `${formatIndianNumber(issuedTotals.agIso)} Sheets` : '-'),
      ugValue: isInchDia
        ? (issuedTotals.ugInch !== null ? `${formatIndianNumber(issuedTotals.ugInch)} ID` : '-')
        : (issuedTotals.ugIso !== null ? `${formatIndianNumber(issuedTotals.ugIso)} Sheets` : '-')
    }
  ];

  const remainingDonutColor = theme === 'dark' ? '#334155' : '#E2E8F0';

  return (
    <div
      ref={analyticsDashboardRef}
      style={{
        width: '100%',
        marginBottom: '28px',
        fontFamily: "'Poppins', Arial, sans-serif"
      }}
    >
      {/* ==================== SECTION 1: PROJECT SCOPE ANALYTICS ==================== */}
      <div
        style={{
          background: 'var(--bg-card, #FFFFFF)',
          borderRadius: '16px',
          border: '1px solid var(--border-color)',
          boxShadow: 'var(--shadow-card)',
          padding: '20px 24px',
          marginBottom: '20px'
        }}
      >
        {/* Section Header: Title on Left, Metric Selector on Right */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '14px',
            marginBottom: '20px',
            borderBottom: '1px solid var(--border-color)',
            paddingBottom: '16px'
          }}
        >
          {/* Section Title */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                background: 'rgba(6, 182, 212, 0.12)',
                color: 'var(--accent-cyan, #06B6D4)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0
              }}
            >
              <Layers size={18} />
            </div>
            <div>
              <h3
                style={{
                  margin: 0,
                  fontSize: '16.5px',
                  fontWeight: 800,
                  color: 'var(--text-primary)',
                  letterSpacing: '0.2px'
                }}
              >
                PROJECT SCOPE ANALYTICS
              </h3>
              <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', fontWeight: 500 }}>
              </div>
            </div>
          </div>

          {/* Top-Right: PDF Export Button + Metric Filter Selector */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            {/* PDF Export Button (Placed immediately to the left of Metric Selector) */}
            <button
              type="button"
              onClick={handleExportScopePdf}
              disabled={isExportingPdf}
              title={isInchDia ? 'Export Project Scope Analytics (InchDia) PDF' : 'Export Project Scope Analytics (No. of ISO Sheets) PDF'}
              style={{
                height: '32px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '0 13px',
                borderRadius: '8px',
                border: 'none',
                background: 'linear-gradient(135deg, #06B6D4 0%, #0284C7 100%)',
                color: '#FFFFFF',
                fontWeight: 700,
                fontSize: '11.5px',
                cursor: isExportingPdf ? 'not-allowed' : 'pointer',
                opacity: isExportingPdf ? 0.7 : 1,
                boxShadow: '0 2px 6px rgba(2, 132, 199, 0.28)',
                transition: 'all 0.16s ease',
                whiteSpace: 'nowrap',
                boxSizing: 'border-box'
              }}
              onMouseEnter={(e) => {
                if (!isExportingPdf) {
                  e.currentTarget.style.boxShadow = '0 4px 12px rgba(2, 132, 199, 0.4)';
                  e.currentTarget.style.transform = 'translateY(-1px)';
                }
              }}
              onMouseLeave={(e) => {
                if (!isExportingPdf) {
                  e.currentTarget.style.boxShadow = '0 2px 6px rgba(2, 132, 199, 0.28)';
                  e.currentTarget.style.transform = 'translateY(0)';
                }
              }}
            >
              {isExportingPdf ? (
                <Loader2 size={13} className="spin" />
              ) : (
                <Download size={13} />
              )}
              <span>{isExportingPdf ? 'Exporting PDF...' : 'PDF Export'}</span>
            </button>

            {/* Top-Right Metric Filter Selector: [ InchDia ] [ No. of ISO Sheets ] */}
            <div
              role="group"
              aria-label="Metric Selector"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                padding: '3px',
                borderRadius: '10px',
                background: theme === 'dark' ? 'rgba(15, 23, 42, 0.85)' : '#F1F5F9',
                border: theme === 'dark' ? '1px solid rgba(56, 189, 248, 0.3)' : '1px solid var(--border-color, #E2E8F0)',
                gap: '2px'
              }}
            >
            {[
              { id: 'inchdia', label: 'InchDia' },
              { id: 'iso_sheets', label: 'No. of ISO Sheets' }
            ].map(item => {
              const isActive = selectedMetric === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedMetric(item.id)}
                  style={{
                    border: 'none',
                    outline: 'none',
                    cursor: 'pointer',
                    padding: '6px 14px',
                    borderRadius: '8px',
                    fontSize: '12px',
                    fontWeight: isActive ? 750 : 600,
                    background: isActive
                      ? 'linear-gradient(135deg, #0284C7 0%, #0369A1 100%)'
                      : 'transparent',
                    color: isActive
                      ? '#FFFFFF'
                      : (theme === 'dark' ? '#94A3B8' : 'var(--text-secondary, #475569)'),
                    boxShadow: isActive ? '0 2px 6px rgba(2, 132, 199, 0.35)' : 'none',
                    transition: 'all 0.16s ease',
                    whiteSpace: 'nowrap'
                  }}
                  onMouseEnter={(e) => {
                    if (!isActive) {
                      e.currentTarget.style.color = theme === 'dark' ? '#F8FAFC' : 'var(--text-primary)';
                      e.currentTarget.style.background = theme === 'dark' ? 'rgba(56, 189, 248, 0.12)' : 'rgba(2, 132, 199, 0.08)';
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (!isActive) {
                      e.currentTarget.style.color = theme === 'dark' ? '#94A3B8' : 'var(--text-secondary, #475569)';
                      e.currentTarget.style.background = 'transparent';
                    }
                  }}
                >
                  {item.label}
                </button>
              );
            })}
            </div>
          </div>
        </div>

        {/* 4 Scope & Line Number Analytics Cards */}
        <div
          ref={scopeAnalyticsRef}
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
            gap: '16px',
            marginBottom: '24px'
          }}
        >
          {/* Card 1: AG SCOPE */}
          <div
            style={{
              background: 'var(--bg-input, #F8FAFC)',
              borderRadius: '12px',
              border: '1px solid var(--border-color)',
              padding: '16px'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <span style={{ fontSize: '13px', fontWeight: 700, color: '#0284C7' }}>AG SCOPE</span>
              <span style={{
                fontSize: '12px',
                fontWeight: 700,
                color: '#0284C7',
                background: 'rgba(2, 132, 199, 0.12)',
                padding: '2px 8px',
                borderRadius: '4px'
              }}>
                {agProgressPct !== '-' && agProgressPct !== 'N/A' ? `${agProgressPct}%` : '0%'}
              </span>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', marginBottom: '4px' }}>
              <span style={{ color: theme === 'dark' ? '#E2E8F0' : 'black' }}>Scope:</span>
              <strong style={{ color: 'var(--text-primary)' }}>
                {displayAgScope !== null && displayAgScope !== undefined
                  ? `${formatIndianNumber(displayAgScope)}${isInchDia ? ' ID' : ''}`
                  : '-'}
              </strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', marginBottom: '10px' }}>
              <span style={{ color: theme === 'dark' ? '#E2E8F0' : 'black' }}>
                Spooling Completed:
              </span>
              <strong style={{ color: '#0284C7' }}>
                {activeAgCompleted !== null && activeAgCompleted !== undefined
                  ? `${formatIndianNumber(activeAgCompleted)}${completedUnitSuffix}`
                  : '-'}
              </strong>
            </div>

            {/* Horizontal Progress Bar */}
            <div style={{ width: '100%', height: '8px', background: 'var(--border-color)', borderRadius: '4px', overflow: 'hidden' }}>
              <div
                style={{
                  height: '100%',
                  width: `${Math.min(Math.max(Number(agProgressPct) || 0, 0), 100)}%`,
                  background: 'linear-gradient(90deg, #38BDF8, #0284C7)',
                  borderRadius: '4px',
                  transition: 'width 0.6s ease'
                }}
              />
            </div>
          </div>

          {/* Card 2: UG SCOPE */}
          <div
            style={{
              background: 'var(--bg-input, #F8FAFC)',
              borderRadius: '12px',
              border: '1px solid var(--border-color)',
              padding: '16px'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <span style={{ fontSize: '13px', fontWeight: 700, color: '#059669' }}>UG SCOPE</span>
              <span style={{
                fontSize: '12px',
                fontWeight: 700,
                color: '#059669',
                background: 'rgba(5, 150, 105, 0.12)',
                padding: '2px 8px',
                borderRadius: '4px'
              }}>
                {ugProgressPct !== '-' && ugProgressPct !== 'N/A' ? `${ugProgressPct}%` : '0%'}
              </span>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', marginBottom: '4px' }}>
              <span style={{ color: theme === 'dark' ? '#E2E8F0' : 'black' }}>Scope:</span>
              <strong style={{ color: 'var(--text-primary)' }}>
                {displayUgScope !== null && displayUgScope !== undefined
                  ? `${formatIndianNumber(displayUgScope)}${isInchDia ? ' ID' : ''}`
                  : '-'}
              </strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', marginBottom: '10px' }}>
              <span style={{ color: theme === 'dark' ? '#E2E8F0' : 'black' }}>
                Spooling Completed:
              </span>
              <strong style={{ color: '#059669' }}>
                {activeUgCompleted !== null && activeUgCompleted !== undefined
                  ? `${formatIndianNumber(activeUgCompleted)}${completedUnitSuffix}`
                  : '-'}
              </strong>
            </div>

            {/* Horizontal Progress Bar */}
            <div style={{ width: '100%', height: '8px', background: 'var(--border-color)', borderRadius: '4px', overflow: 'hidden' }}>
              <div
                style={{
                  height: '100%',
                  width: `${Math.min(Math.max(Number(ugProgressPct) || 0, 0), 100)}%`,
                  background: 'linear-gradient(90deg, #34D399, #059669)',
                  borderRadius: '4px',
                  transition: 'width 0.6s ease'
                }}
              />
            </div>
          </div>

          {/* Card 3: OVERALL TOTAL SCOPE */}
          <div
            style={{
              background: 'var(--bg-input, #F8FAFC)',
              borderRadius: '12px',
              border: '1px solid var(--border-color)',
              padding: '16px'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
              <span style={{ fontSize: '13px', fontWeight: 700, color: '#D97706' }}>OVERALL TOTAL SCOPE</span>
              <span style={{
                fontSize: '12px',
                fontWeight: 700,
                color: '#D97706',
                background: 'rgba(217, 119, 6, 0.12)',
                padding: '2px 8px',
                borderRadius: '4px'
              }}>
                {overallProgressPct !== '-' && overallProgressPct !== 'N/A' ? `${overallProgressPct}%` : '0%'}
              </span>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', marginBottom: '4px' }}>
              <span style={{ color: theme === 'dark' ? '#E2E8F0' : 'black' }}>Overall Scope (AG + UG):</span>
              <strong style={{ color: '#D97706' }}>
                {displayTotalScope !== null && displayTotalScope !== undefined
                  ? `${formatIndianNumber(displayTotalScope)}${isInchDia ? ' ID' : ''}`
                  : '-'}
              </strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', marginBottom: '10px' }}>
              <span style={{ color: theme === 'dark' ? '#E2E8F0' : 'black' }}>
                Spooling Completed:
              </span>
              <strong style={{ color: '#06B6D4' }}>
                {activeOverallCompleted !== null && activeOverallCompleted !== undefined
                  ? `${formatIndianNumber(activeOverallCompleted)}${completedUnitSuffix}`
                  : '-'}
              </strong>
            </div>

            {/* Horizontal Progress Bar */}
            <div style={{ width: '100%', height: '8px', background: 'var(--border-color)', borderRadius: '4px', overflow: 'hidden' }}>
              <div
                style={{
                  height: '100%',
                  width: `${Math.min(Math.max(Number(overallProgressPct) || 0, 0), 100)}%`,
                  background: 'linear-gradient(90deg, #F59E0B, #D97706)',
                  borderRadius: '4px',
                  transition: 'width 0.6s ease'
                }}
              />
            </div>
          </div>

          {/* Card 4: LINE NUMBERS */}
          <div
            ref={lineNumbersRef}
            style={{
              background: 'var(--bg-input, #F8FAFC)',
              borderRadius: '12px',
              border: '1px solid var(--border-color)',
              padding: '16px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between'
            }}
          >
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{ fontSize: '13px', fontWeight: 700, color: '#8B5CF6' }}>LINE NUMBERS</span>

                </div>
                <span style={{
                  fontSize: '12px',
                  fontWeight: 700,
                  color: '#8B5CF6',
                  background: 'rgba(139, 92, 246, 0.12)',
                  padding: '2px 8px',
                  borderRadius: '4px'
                }}>
                  Total Line Count
                </span>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', fontSize: '12px', marginBottom: '4px' }}>
                <span style={{ color: theme === 'dark' ? '#E2E8F0' : 'black' }}>Total Lines Count:</span>
                <strong style={{ fontSize: '18px', fontWeight: 800, color: 'var(--text-primary)', fontFamily: 'var(--font-mono)' }}>
                  {!isLineNumberAvailable ? '-' : formatIndianNumber(totalLines ?? 0)}
                </strong>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', fontSize: '12px', marginBottom: '4px', gap: '8px' }}>
                <span style={{ color: theme === 'dark' ? '#E2E8F0' : 'black' }}>Active Line Count:</span>
                <strong style={{ fontSize: '15px', fontWeight: 800, color: 'var(--text-primary)', fontFamily: 'var(--font-mono)', textAlign: 'right' }}>
                  {!isLineNumberAvailable ? '-' : formatIndianNumber(activeLines ?? 0)}
                 
                </strong>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', marginBottom: '8px' }}>
                <span style={{ color: theme === 'dark' ? '#E2E8F0' : 'black' }}>
                  AG / UG Breakdown:
                </span>
                <span style={{ fontSize: '12px' }}>
                  <strong style={{ color: '#0284C7' }}>AG: {!isLineNumberAvailable ? '-' : formatIndianNumber(agLines ?? 0)}</strong>
                  <span style={{ margin: '0 6px', color: 'var(--text-muted)' }}>|</span>
                  <strong style={{ color: '#059669' }}>UG: {!isLineNumberAvailable ? '-' : formatIndianNumber(ugLines ?? 0)}</strong>
                </span>
              </div>

              {/* Category-wise Normal Line Number Counts */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, 1fr)',
                  gap: '6px',
                  marginTop: '8px',
                  marginBottom: '10px'
                }}
              >
                <div
                  style={{
                    padding: '4px 8px',
                    borderRadius: '6px',
                    background: 'rgba(139, 92, 246, 0.08)',
                    border: '1px solid rgba(139, 92, 246, 0.22)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    fontSize: '11px'
                  }}
                >
                  <span style={{ color: '#8B5CF6', fontWeight: 700 }}>Fresh:</span>
                  <strong style={{ color: 'var(--text-primary)', fontFamily: 'var(--font-mono)' }}>
                    {!isLineNumberAvailable ? '-' : formatIndianNumber(freshLines ?? 0)}
                  </strong>
                </div>
                <div
                  style={{
                    padding: '4px 8px',
                    borderRadius: '6px',
                    background: 'rgba(249, 115, 22, 0.08)',
                    border: '1px solid rgba(249, 115, 22, 0.22)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    fontSize: '11px'
                  }}
                >
                  <span style={{ color: '#F97316', fontWeight: 700 }}>Revision:</span>
                  <strong style={{ color: 'var(--text-primary)', fontFamily: 'var(--font-mono)' }}>
                    {!isLineNumberAvailable ? '-' : formatIndianNumber(revisionLines ?? 0)}
                  </strong>
                </div>
                <div
                  style={{
                    padding: '4px 8px',
                    borderRadius: '6px',
                    background: 'rgba(2, 132, 199, 0.08)',
                    border: '1px solid rgba(2, 132, 199, 0.22)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    fontSize: '11px'
                  }}
                >
                  <span style={{ color: '#0284C7', fontWeight: 700 }}>Void:</span>
                  <strong style={{ color: 'var(--text-primary)', fontFamily: 'var(--font-mono)' }}>
                    {!isLineNumberAvailable ? '-' : formatIndianNumber(voidLines ?? 0)}
                  </strong>
                </div>
                <div
                  style={{
                    padding: '4px 8px',
                    borderRadius: '6px',
                    background: 'rgba(239, 68, 68, 0.08)',
                    border: '1px solid rgba(239, 68, 68, 0.22)',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    fontSize: '11px'
                  }}
                >
                  <span style={{ color: '#EF4444', fontWeight: 700 }}>Deleted:</span>
                  <strong style={{ color: 'var(--text-primary)', fontFamily: 'var(--font-mono)' }}>
                    {!isLineNumberAvailable ? '-' : formatIndianNumber(deletedLines ?? 0)}
                  </strong>
                </div>
              </div>
            </div>

            {/* Horizontal Indicator Bar */}
            <div style={{ width: '100%', height: '8px', background: 'var(--border-color)', borderRadius: '4px', overflow: 'hidden' }}>
              <div
                style={{
                  height: '100%',
                  width: `${isLineNumberAvailable && (totalLines ?? 0) > 0 ? 100 : 0}%`,
                  background: 'linear-gradient(90deg, #A78BFA, #8B5CF6)',
                  borderRadius: '4px',
                  transition: 'width 0.6s ease'
                }}
              />
            </div>
          </div>
        </div>

        {/* Activity Execution Pipeline */}
        <div>
          <div
            style={{
              fontSize: '11px',
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.5px',
              color: 'var(--accent-cyan, #06B6D4)',
              marginBottom: '10px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <TrendingUp size={13} />
              <span>
                Activity Execution Pipeline ({isInchDia ? 'Cumulative InchDia Progress' : 'Cumulative ISO Sheets Progress'})
              </span>
            </div>

          </div>

          <div
            ref={pipelineRef}
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
              gap: '10px'
            }}
          >
            {pipelineStages.map((stage) => (
              <div
                key={stage.shortName}
                style={{
                  background: 'var(--bg-input, #F8FAFC)',
                  borderRadius: '10px',
                  border: '1px solid var(--border-color)',
                  borderLeft: `3px solid ${stage.color}`,
                  padding: '10px 12px',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '2px',
                  transition: 'transform 0.15s ease, box-shadow 0.15s ease',
                  boxSizing: 'border-box'
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.boxShadow = '0 2px 8px rgba(0, 0, 0, 0.08)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.boxShadow = 'none';
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ fontSize: '11px', fontWeight: 800, color: stage.color }}>
                    {stage.shortName}
                  </span>
                  <span style={{ fontSize: '10.5px', fontWeight: 600, color: theme === 'dark' ? '#E2E8F0' : 'black' }}>
                    {stage.pct}
                  </span>
                </div>
                <div style={{
                  fontSize: '13px',
                  fontWeight: 800,
                  color: 'var(--text-primary)',
                  fontFamily: 'var(--font-mono)'
                }}>
                  {stage.value}
                </div>
                <div style={{
                  fontSize: '10px',
                  color: theme === 'dark' ? '#CBD5E1' : 'black',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                  marginBottom: '4px'
                }}>
                  {stage.name}
                </div>

                {/* AG / UG Breakdown Row */}
                <div style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  paddingTop: '6px',
                  borderTop: '1px dashed var(--border-color)',
                  fontSize: '10.5px'
                }}>
                  <span>
                    <strong style={{ color: '#0284C7' }}>AG:</strong> <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, color: theme === 'dark' ? '#E2E8F0' : 'black' }}>{stage.agValue}</span>
                  </span>
                  <span>
                    <strong style={{ color: '#059669' }}>UG:</strong> <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, color: theme === 'dark' ? '#E2E8F0' : 'black' }}>{stage.ugValue}</span>
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* ==================== SECTION 2: COMPLETED ACTIVITY ANALYTICS (5 CARDS) ==================== */}
      <div>
        {(() => {
          const spoolProgNum = Number(spoolTotals.progressPct);
          const checkingProgNum = Number(checkingTotals.progressPct);
          const ealpsProgNum = Number(ealpsTotals.progressPct);
          const issuedProgNum = Number(issuedTotals.progressPct);

          const isProjectCompleted = Boolean(
            activities?.hold_for?.project_completed ??
            activities?.hold?.project_completed ??
            (
              isScopePersisted &&
              !isNaN(spoolProgNum) && spoolProgNum >= 100 &&
              !isNaN(checkingProgNum) && checkingProgNum >= 100 &&
              !isNaN(ealpsProgNum) && ealpsProgNum >= 100 &&
              !isNaN(issuedProgNum) && issuedProgNum >= 100
            )
          );

          const hasHoldData = Boolean(
            activities?.hold_for?.has_hold ??
            activities?.hold?.has_hold ??
            (
              (holdData.raw?.record_count !== undefined && holdData.raw?.record_count !== null)
                ? Number(holdData.raw.record_count) > 0
                : (
                    (isInchDia ? (holdTotals.totalInch !== null && holdTotals.totalInch > 0) : (holdTotals.totalIso !== null && holdTotals.totalIso > 0)) ||
                    (holdData.raw?.hold_records !== undefined && Number(holdData.raw?.hold_records) > 0)
                  )
            )
          );

          return (
            <>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  marginBottom: '16px'
                }}
              >
                <div
                  style={{
                    width: '28px',
                    height: '28px',
                    borderRadius: '6px',
                    background: 'rgba(6, 182, 212, 0.12)',
                    color: 'var(--accent-cyan, #06B6D4)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0
                  }}
                >
                  <PieChart size={16} />
                </div>
                <div>
                  <h3
                    style={{
                      margin: 0,
                      fontSize: '16px',
                      fontWeight: 800,
                      color: 'var(--text-primary)',
                      letterSpacing: '0.2px'
                    }}
                  >
                    ACTIVITY ANALYTICS
                  </h3>
                </div>
              </div>

              {/* 5 Cards Responsive Grid: Desktop: 5 in a row or 3 + 2, Mobile: 1 per row */}
              <div
                ref={completedActivitiesRef}
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
                  gap: '18px'
                }}
              >
                {/* Card 1: SPOOLING (Cyan) */}
                <ActivityDonutCard
                  title="Spooling"
                  subtitle="Spoolgen Completed"
                  accentColor="#06B6D4"
                  bgTint="rgba(6, 182, 212, 0.10)"
                  borderTint="rgba(6, 182, 212, 0.25)"
                  remainingColor={remainingDonutColor}
                  progressPct={isInchDia ? spoolTotals.progressPct : spoolTotals.isoProgressPct}
                  isScopeAvailable={isActiveScopePersisted}
                  isInchDia={isInchDia}
                  totalValue={isInchDia ? spoolTotals.totalInch : spoolTotals.totalIso}
                  agValue={isInchDia ? spoolTotals.agInch : spoolTotals.agIso}
                  ugValue={isInchDia ? spoolTotals.ugInch : spoolTotals.ugIso}
                  freshValue={isInchDia ? spoolTotals.freshInch : spoolTotals.freshIso}
                  revisionValue={isInchDia ? spoolTotals.revisionInch : spoolTotals.revisionIso}
                  voidValue={isInchDia ? spoolTotals.voidInch : spoolTotals.voidIso}
                  deletedValue={isInchDia ? spoolTotals.deletedInch : spoolTotals.deletedIso}
                />

                {/* Card 2: CHECKING (Purple) */}
                <ActivityDonutCard
                  title="Checking"
                  subtitle="Spoolgen ISO Checking"
                  accentColor="#8B5CF6"
                  bgTint="rgba(139, 92, 246, 0.10)"
                  borderTint="rgba(139, 92, 246, 0.25)"
                  remainingColor={remainingDonutColor}
                  progressPct={isInchDia ? checkingTotals.progressPct : checkingTotals.isoProgressPct}
                  isScopeAvailable={isActiveScopePersisted}
                  isInchDia={isInchDia}
                  totalValue={isInchDia ? checkingTotals.totalInch : checkingTotals.totalIso}
                  agValue={isInchDia ? checkingTotals.agInch : checkingTotals.agIso}
                  ugValue={isInchDia ? checkingTotals.ugInch : checkingTotals.ugIso}
                  freshValue={isInchDia ? checkingTotals.freshInch : checkingTotals.freshIso}
                  revisionValue={isInchDia ? checkingTotals.revisionInch : checkingTotals.revisionIso}
                  voidValue={isInchDia ? checkingTotals.voidInch : checkingTotals.voidIso}
                  deletedValue={isInchDia ? checkingTotals.deletedInch : checkingTotals.deletedIso}
                />

                {/* Card 3: eALPS (Sky Blue) */}
                <ActivityDonutCard
                  title="eALPS"
                  subtitle="eALPS Upload Completed"
                  accentColor="#0284C7"
                  bgTint="rgba(2, 132, 199, 0.10)"
                  borderTint="rgba(2, 132, 199, 0.25)"
                  remainingColor={remainingDonutColor}
                  progressPct={isInchDia ? ealpsTotals.progressPct : ealpsTotals.isoProgressPct}
                  isScopeAvailable={isActiveScopePersisted}
                  isInchDia={isInchDia}
                  totalValue={isInchDia ? ealpsTotals.totalInch : ealpsTotals.totalIso}
                  agValue={isInchDia ? ealpsTotals.agInch : ealpsTotals.agIso}
                  ugValue={isInchDia ? ealpsTotals.ugInch : ealpsTotals.ugIso}
                  freshValue={isInchDia ? ealpsTotals.freshInch : ealpsTotals.freshIso}
                  revisionValue={isInchDia ? ealpsTotals.revisionInch : ealpsTotals.revisionIso}
                  voidValue={isInchDia ? ealpsTotals.voidInch : ealpsTotals.voidIso}
                  deletedValue={isInchDia ? ealpsTotals.deletedInch : ealpsTotals.deletedIso}
                />

                {/* Card 4: ISSUED STATUS (Pink / Magenta) */}
                <ActivityDonutCard
                  title="Issued Status"
                  subtitle="Issued to Site"
                  accentColor="#EC4899"
                  bgTint="rgba(236, 72, 153, 0.10)"
                  borderTint="rgba(236, 72, 153, 0.25)"
                  remainingColor={remainingDonutColor}
                  progressPct={isInchDia ? issuedTotals.progressPct : issuedTotals.isoProgressPct}
                  isScopeAvailable={isActiveScopePersisted}
                  isInchDia={isInchDia}
                  totalValue={isInchDia ? issuedTotals.totalInch : issuedTotals.totalIso}
                  agValue={isInchDia ? issuedTotals.agInch : issuedTotals.agIso}
                  ugValue={isInchDia ? issuedTotals.ugInch : issuedTotals.ugIso}
                  freshValue={isInchDia ? issuedTotals.freshInch : issuedTotals.freshIso}
                  revisionValue={isInchDia ? issuedTotals.revisionInch : issuedTotals.revisionIso}
                  voidValue={isInchDia ? issuedTotals.voidInch : issuedTotals.voidIso}
                  deletedValue={isInchDia ? issuedTotals.deletedInch : issuedTotals.deletedIso}
                />

                {/* Card 5: HOLD FOR (Amber) */}
                <ActivityDonutCard
                  title="Hold For"
                  subtitle="On Hold By Engg / Site"
                  accentColor="#F59E0B"
                  bgTint="rgba(245, 158, 11, 0.10)"
                  borderTint="rgba(245, 158, 11, 0.25)"
                  remainingColor={remainingDonutColor}
                  progressPct={null}
                  isScopeAvailable={false}
                  isInchDia={isInchDia}
                  isHold={true}
                  isProjectCompleted={isProjectCompleted}
                  hasHoldData={hasHoldData}
                  totalValue={isInchDia ? holdTotals.totalInch : holdTotals.totalIso}
                  agValue={isInchDia ? holdTotals.agInch : holdTotals.agIso}
                  ugValue={isInchDia ? holdTotals.ugInch : holdTotals.ugIso}
                  freshValue={isInchDia ? holdTotals.freshInch : holdTotals.freshIso}
                  revisionValue={isInchDia ? holdTotals.revisionInch : holdTotals.revisionIso}
                  voidValue={isInchDia ? holdTotals.voidInch : holdTotals.voidIso}
                  deletedValue={isInchDia ? holdTotals.deletedInch : holdTotals.deletedIso}
                />
              </div>

              {/* ==================== SECTION 3: BALANCE ACTIVITY ANALYTICS (4 CARDS) ==================== */}
              <div style={{ marginTop: '28px' }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    marginBottom: '16px'
                  }}
                >
                  <div
                    style={{
                      width: '28px',
                      height: '28px',
                      borderRadius: '6px',
                      background: 'rgba(217, 119, 6, 0.12)',
                      color: '#D97706',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0
                    }}
                  >
                    <PieChart size={16} />
                  </div>
                  <div>
                    <h3
                      style={{
                        margin: 0,
                        fontSize: '16px',
                        fontWeight: 800,
                        color: 'var(--text-primary)',
                        letterSpacing: '0.2px'
                      }}
                    >
                      BALANCE ACTIVITY ANALYTICS
                    </h3>
                  </div>

                </div>

                {/* Balance Cards Responsive Grid: 4 Cards (Spooling Balance, Checking Balance, eALPS Balance, Issued Status Balance) */}
                <div
                  ref={balanceActivitiesRef}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                    gap: '18px'
                  }}
                >
                  {/* Card 1: SPOOLING BALANCE (Cyan) */}
                  <BalanceDonutCard
                    title="Spooling Balance"
                    subtitle="Spoolgen Remaining"
                    accentColor="#06B6D4"
                    bgTint="rgba(6, 182, 212, 0.10)"
                    borderTint="rgba(6, 182, 212, 0.25)"
                    remainingColor={remainingDonutColor}
                    balancePct={isInchDia ? spoolTotals.balancePct : spoolTotals.isoBalancePct}
                    isScopeAvailable={isActiveScopePersisted}
                    isInchDia={isInchDia}
                    totalBalanceValue={isInchDia ? spoolTotals.balanceInch : spoolTotals.balanceIso}
                    agBalanceValue={isInchDia ? spoolTotals.agBalanceInch : spoolTotals.agBalanceIso}
                    ugBalanceValue={isInchDia ? spoolTotals.ugBalanceInch : spoolTotals.ugBalanceIso}
                  />

                  {/* Card 2: CHECKING BALANCE (Purple) */}
                  <BalanceDonutCard
                    title="Checking Balance"
                    subtitle="Spoolgen Checking Remaining"
                    accentColor="#8B5CF6"
                    bgTint="rgba(139, 92, 246, 0.10)"
                    borderTint="rgba(139, 92, 246, 0.25)"
                    remainingColor={remainingDonutColor}
                    balancePct={isInchDia ? checkingTotals.balancePct : checkingTotals.isoBalancePct}
                    isScopeAvailable={isActiveScopePersisted}
                    isInchDia={isInchDia}
                    totalBalanceValue={isInchDia ? checkingTotals.balanceInch : checkingTotals.balanceIso}
                    agBalanceValue={isInchDia ? checkingTotals.agBalanceInch : checkingTotals.agBalanceIso}
                    ugBalanceValue={isInchDia ? checkingTotals.ugBalanceInch : checkingTotals.ugBalanceIso}
                  />

                  {/* Card 3: eALPS BALANCE (Sky Blue) */}
                  <BalanceDonutCard
                    title="eALPS Balance"
                    subtitle="eALPS Upload Remaining"
                    accentColor="#0284C7"
                    bgTint="rgba(2, 132, 199, 0.10)"
                    borderTint="rgba(2, 132, 199, 0.25)"
                    remainingColor={remainingDonutColor}
                    balancePct={isInchDia ? ealpsTotals.balancePct : ealpsTotals.isoBalancePct}
                    isScopeAvailable={isActiveScopePersisted}
                    isInchDia={isInchDia}
                    totalBalanceValue={isInchDia ? ealpsTotals.balanceInch : ealpsTotals.balanceIso}
                    agBalanceValue={isInchDia ? ealpsTotals.agBalanceInch : ealpsTotals.agBalanceIso}
                    ugBalanceValue={isInchDia ? ealpsTotals.ugBalanceInch : ealpsTotals.ugBalanceIso}
                  />

                  {/* Card 4: ISSUED STATUS BALANCE (Pink / Magenta) */}
                  <BalanceDonutCard
                    title="Issued Status Balance"
                    subtitle="Issued to Site Remaining"
                    accentColor="#EC4899"
                    bgTint="rgba(236, 72, 153, 0.10)"
                    borderTint="rgba(236, 72, 153, 0.25)"
                    remainingColor={remainingDonutColor}
                    balancePct={isInchDia ? issuedTotals.balancePct : issuedTotals.isoBalancePct}
                    isScopeAvailable={isActiveScopePersisted}
                    isInchDia={isInchDia}
                    totalBalanceValue={isInchDia ? issuedTotals.balanceInch : issuedTotals.balanceIso}
                    agBalanceValue={isInchDia ? issuedTotals.agBalanceInch : issuedTotals.agBalanceIso}
                    ugBalanceValue={isInchDia ? issuedTotals.ugBalanceInch : issuedTotals.ugBalanceIso}
                  />
                </div>
              </div>
            </>
          );
        })()}
      </div>

    </div>
  );
}
