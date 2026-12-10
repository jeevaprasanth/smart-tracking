import React, { useState } from 'react';
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer } from 'recharts';
import { FileSpreadsheet, Tag, Zap, CheckCircle2, CheckSquare, PieChart as PieIcon } from 'lucide-react';
import { formatWholeNumber } from './KpiCards.jsx';
import { formatPercentage } from '../utils/formatters.js';

/**
 * Custom Interactive Tooltip for Clean Donut Progress Chart
 */
function DonutTooltip({ active, payload, activityName, color, completedInchDia, isoSheets, scopeInchDia, progressOutOf25 }) {
  if (active && payload && payload.length > 0) {
    const data = payload[0].payload;
    const isCompletedSlice = data.name === 'Completed';

    if (!isCompletedSlice && progressOutOf25 !== null) {
      const remainingInch = Math.max(0, scopeInchDia - completedInchDia);
      return (
        <div
          className="chart-tooltip-solid-card"
          style={{
            background: 'var(--bg-tooltip-solid, #ffffff)',
            border: '1px solid var(--border-tooltip-solid, #e2e8f0)',
            borderRadius: '12px',
            padding: '10px 14px',
            boxShadow: 'var(--shadow-tooltip-solid, 0 12px 30px rgba(15, 23, 42, 0.22))',
            fontSize: '12px',
            color: 'var(--text-tooltip-primary, #1e293b)',
            minWidth: '185px',
            pointerEvents: 'none',
            opacity: 1,
            backdropFilter: 'none',
            WebkitBackdropFilter: 'none',
            zIndex: 99999
          }}
        >
          <strong style={{ color: 'var(--text-tooltip-muted, #64748b)', display: 'block', marginBottom: '6px' }}>
            Remaining Activity Scope
          </strong>
          <div style={{ display: 'flex', justifyContent: 'space-between', margin: '3px 0' }}>
            <span style={{ color: 'var(--text-tooltip-muted, #64748b)' }}>Remaining %:</span>
            <strong style={{ fontFamily: 'var(--font-mono)' }}>
              {formatPercentage(Math.max(0, 25.0 - progressOutOf25), { decimals: 1 })} / 25%
            </strong>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', margin: '3px 0' }}>
            <span style={{ color: 'var(--text-tooltip-muted, #64748b)' }}>Remaining InchDia:</span>
            <strong style={{ fontFamily: 'var(--font-mono)' }}>
              {formatWholeNumber(remainingInch)}
            </strong>
          </div>
        </div>
      );
    }

    return (
      <div
        className="chart-tooltip-solid-card"
        style={{
          background: 'var(--bg-tooltip-solid, #ffffff)',
          border: `1.5px solid ${color}`,
          borderRadius: '12px',
          padding: '12px 16px',
          boxShadow: 'var(--shadow-tooltip-solid, 0 12px 30px rgba(15, 23, 42, 0.22))',
          fontSize: '12px',
          color: 'var(--text-tooltip-primary, #1e293b)',
          minWidth: '200px',
          pointerEvents: 'none',
          opacity: 1,
          backdropFilter: 'none',
          WebkitBackdropFilter: 'none',
          zIndex: 99999
        }}
      >
        <strong style={{ color: color, display: 'block', marginBottom: '6px', fontSize: '13px' }}>
          {activityName}
        </strong>
        <div style={{ display: 'flex', justifyContent: 'space-between', margin: '3px 0' }}>
          <span style={{ color: 'var(--text-muted, #64748b)' }}>Activity Progress:</span>
          <strong style={{ fontFamily: 'var(--font-mono)', color: color }}>
            {progressOutOf25 !== null ? `${formatPercentage(progressOutOf25, { decimals: 1 })} / 100%` : '-'}
          </strong>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', margin: '3px 0' }}>
          <span style={{ color: 'var(--text-muted, #64748b)' }}>Completed InchDia:</span>
          <strong style={{ fontFamily: 'var(--font-mono)' }}>
            {formatWholeNumber(completedInchDia)}
          </strong>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', margin: '3px 0' }}>
          <span style={{ color: 'var(--text-muted, #64748b)' }}>ISO Sheets:</span>
          <strong style={{ fontFamily: 'var(--font-mono)' }}>
            {formatWholeNumber(isoSheets)}
          </strong>
        </div>
        {scopeInchDia > 0 && (
          <div style={{
            marginTop: '5px',
            paddingTop: '4px',
            borderTop: '1px dashed var(--border-color, #e2e8f0)',
            fontSize: '11px',
            color: 'var(--text-muted, #64748b)',
            display: 'flex',
            justifyContent: 'space-between'
          }}>
            <span>Total Scope Target:</span>
            <span style={{ fontFamily: 'var(--font-mono)' }}>{formatWholeNumber(scopeInchDia)}</span>
          </div>
        )}
      </div>
    );
  }
  return null;
}

/**
 * Clean Single Donut Chart Card (0-100% Independent Scale)
 */
function DonutProgressCard({
  title,
  subtitle,
  icon: Icon,
  percentage,
  completedInchDia,
  scopeInchDia,
  isoSheets,
  color = '#2563EB',
  statusLabel
}) {
  const [isHovered, setIsHovered] = useState(false);

  const isNA = percentage === null || percentage === undefined;
  const rawPct = isNA ? null : Math.min(Number(percentage), 100.0);
  const displayPct = isNA ? 'N/A' : `${formatPercentage(rawPct, { decimals: 1 })} / 100%`;
  
  // Visual fill is relative to full scope target (completed / totalScope * 100)
  const chartVal = !isNA && scopeInchDia > 0
    ? Math.min(100, Math.max(0, (completedInchDia / scopeInchDia) * 100.0))
    : 0;
  const remainingPct = isNA ? 100 : Math.max(0, 100 - chartVal);

  const chartData = [
    { name: 'Completed', value: isNA || chartVal === 0 ? 0.0001 : chartVal, color: isNA ? '#E2E8F0' : color },
    { name: 'Remaining', value: isNA || chartVal === 0 ? 99.9999 : remainingPct, color: '#E2E8F0' }
  ];

  return (
    <div
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      style={{
        background: 'var(--bg-card, #ffffff)',
        border: '1px solid var(--border-color, #e2e8f0)',
        borderRadius: '16px',
        padding: '20px',
        boxShadow: isHovered
          ? '0 10px 24px -4px rgba(0, 0, 0, 0.08), 0 4px 10px -2px rgba(0, 0, 0, 0.04)'
          : 'var(--shadow-card, 0 1px 3px 0 rgba(0, 0, 0, 0.1))',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        position: 'relative',
        transition: 'all 0.25s ease-in-out',
        transform: isHovered ? 'translateY(-2px)' : 'none'
      }}
    >
      {/* Top Header */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: '8px'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <div style={{
            background: `${color}15`,
            color: color,
            padding: '6px',
            borderRadius: '8px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}>
            <Icon size={16} />
          </div>
          <div>
            <h4 style={{
              fontSize: '15px',
              fontWeight: 700,
              color: 'var(--text-primary, #1e293b)',
              margin: 0
            }}>
              {title}
            </h4>
            <span style={{ fontSize: '11.5px', color: 'var(--text-muted, #64748b)' }}>
              {subtitle}
            </span>
          </div>
        </div>

        <span style={{
          fontSize: '11.5px',
          fontWeight: 700,
          color: isNA ? 'var(--text-muted)' : color,
          background: isNA ? 'var(--bg-hover)' : `${color}12`,
          padding: '3px 9px',
          borderRadius: '10px',
          fontFamily: 'var(--font-mono)'
        }}>
          {statusLabel || displayPct}
        </span>
      </div>

      {/* Clean Donut Chart with Center Percentage */}
      <div
        className="ui-chart-reveal"
        style={{
          width: '100%',
          height: '165px',
          position: 'relative',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          margin: '6px 0'
        }}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={chartData}
              cx="50%"
              cy="50%"
              innerRadius={52}
              outerRadius={72}
              startAngle={90}
              endAngle={-270}
              dataKey="value"
              isAnimationActive={true}
              animationDuration={320}
              animationEasing="ease-out"
            >
              {chartData.map((entry, index) => (
                <Cell
                  key={`cell-${index}`}
                  fill={entry.color}
                  stroke="var(--bg-card, #ffffff)"
                  strokeWidth={2}
                />
              ))}
            </Pie>
            <Tooltip
              allowEscapeViewBox={{ x: true, y: true }}
              wrapperStyle={{ zIndex: 99999, outline: 'none' }}
              content={
                <DonutTooltip
                  activityName={title}
                  color={color}
                  completedInchDia={completedInchDia}
                  isoSheets={isoSheets}
                  scopeInchDia={scopeInchDia}
                  progressOutOf25={rawPct}
                />
              }
            />
          </PieChart>
        </ResponsiveContainer>

        {/* Center Percentage Display inside Donut */}
        <div style={{
          position: 'absolute',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          pointerEvents: 'none',
          userSelect: 'none'
        }}>
          <div style={{
            fontSize: isNA ? '20px' : '23px',
            fontWeight: 800,
            color: isNA ? 'var(--text-muted, #64748b)' : 'var(--text-primary, #1e293b)',
            fontFamily: 'var(--font-mono)',
            letterSpacing: '-0.5px',
            lineHeight: 1
          }}>
            {isNA ? '-' : formatPercentage(rawPct, { decimals: 1 })}
          </div>
          <span style={{
            fontSize: '10px',
            fontWeight: 700,
            color: 'var(--text-muted, #64748b)',
            textTransform: 'uppercase',
            letterSpacing: '0.4px',
            marginTop: '3px'
          }}>
            {isNA ? '-' : 'Out of 100%'}
          </span>
        </div>
      </div>

      {/* Metric Details Below Donut Chart */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: '1fr 1fr',
        gap: '8px',
        width: '100%',
        marginTop: '6px',
        paddingTop: '10px',
        borderTop: '1px solid var(--border-color, #e2e8f0)'
      }}>
        <div style={{
          background: 'var(--bg-input, #f8fafc)',
          borderRadius: '8px',
          padding: '8px 10px',
          border: '1px solid var(--border-color, #e2e8f0)'
        }}>
          <span style={{
            fontSize: '11px',
            color: 'var(--text-muted, #64748b)',
            display: 'block',
            fontWeight: 600
          }}>
            Completed InchDia
          </span>
          <strong style={{
            fontSize: '13.5px',
            color: color,
            fontFamily: 'var(--font-mono)',
            display: 'block',
            marginTop: '1px'
          }}>
            {formatWholeNumber(completedInchDia)}
          </strong>
        </div>

        <div style={{
          background: 'var(--bg-input, #f8fafc)',
          borderRadius: '8px',
          padding: '8px 10px',
          border: '1px solid var(--border-color, #e2e8f0)'
        }}>
          <span style={{
            fontSize: '11px',
            color: 'var(--text-muted, #64748b)',
            display: 'block',
            fontWeight: 600
          }}>
            ISO Sheets
          </span>
          <strong style={{
            fontSize: '13.5px',
            color: 'var(--text-primary, #1e293b)',
            fontFamily: 'var(--font-mono)',
            display: 'block',
            marginTop: '1px'
          }}>
            {formatWholeNumber(isoSheets)}
          </strong>
        </div>
      </div>
    </div>
  );
}

export default function ChartsSection({ charts, activities, summary, progressCharts, manualTotalScope }) {
  // Clean empty state if no chart data
  if (!activities && !progressCharts && !summary) {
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
          background: 'rgba(13, 148, 136, 0.12)',
          color: '#0D9488',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          margin: '0 auto 16px'
        }}>
          <PieIcon size={28} />
        </div>
        <h3 style={{ fontSize: '18px', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 8px 0' }}>
          No Data Available
        </h3>
        <p style={{ fontSize: '13px', color: 'var(--text-muted)', margin: 0, maxWidth: '400px', marginInline: 'auto' }}>
          Select or open a project dashboard to view activity progress charts.
        </p>
      </div>
    );
  }

  // Extract activity models
  const relAct = activities?.rel || {};
  const fmrAct = activities?.fmr || activities?.field_markup || {};
  const spoolgenAct = activities?.spoolgen_status || activities?.autospool || {};
  const checkingAct = activities?.checking_status || activities?.checking || {};
  const ealpsAct = activities?.ealps_status || activities?.ealps || {};

  // Extract progress metrics
  const relMetrics = progressCharts?.rel || relAct.progress || {};
  const fmrMetrics = progressCharts?.field_markup || progressCharts?.fmr || fmrAct.progress || {};
  const spoolgenMetrics = progressCharts?.spoolgen || progressCharts?.spoolgen_status || spoolgenAct.progress || {};
  const checkingMetrics = progressCharts?.checking_status || progressCharts?.checking || checkingAct.progress || {};
  const ealpsMetrics = progressCharts?.ealps || progressCharts?.ealps_status || ealpsAct.progress || {};

  const effectiveManualScope = manualTotalScope !== null && manualTotalScope !== undefined && Number(manualTotalScope) > 0
    ? Number(manualTotalScope)
    : (summary?.manual_total_scope || null);

  // 100% scale formula: MIN((completed / totalScope) * 100.0, 100.0)
  const calcProgPct = (compInch) => {
    if (!effectiveManualScope || effectiveManualScope <= 0) return null;
    const raw = (compInch / effectiveManualScope) * 100.0;
    return Math.min(raw, 100.0);
  };

  const capPct = (val) => val !== null && val !== undefined ? Math.min(Number(val), 100.0) : null;

  // 1. REL (Received Engg LOTs) - Orange / Gold (#F59E0B)
  const relCompletedInch = relMetrics.completed_inchdia !== undefined 
    ? relMetrics.completed_inchdia 
    : (relAct.latest_revision_received?.inchdia ?? ((relAct.fresh?.inchdia || 0) + (relAct.revision?.inchdia || 0)));
  const relPct = capPct(calcProgPct(relCompletedInch) ?? relMetrics.percentage ?? null);
  const relScopeInch = effectiveManualScope || relMetrics.applicable_active_scope_inchdia || relAct.total_scope?.inchdia || summary?.total_inchdia || 0;
  const relIsoSheets = relMetrics.iso_sheets !== undefined ? relMetrics.iso_sheets : (relAct.latest_revision_received?.iso_count ?? relAct.total_scope?.iso_count ?? 0);

  // 2. FMR (Field Markup Received) - Blue (#2563EB)
  const fmrCompletedInch = fmrMetrics.completed_inchdia !== undefined 
    ? fmrMetrics.completed_inchdia 
    : (fmrAct.latest_revision_received?.inchdia ?? ((fmrAct.fresh?.inchdia || 0) + (fmrAct.revision?.inchdia || 0)));
  const fmrPct = capPct(calcProgPct(fmrCompletedInch) ?? fmrMetrics.percentage ?? null);
  const fmrScopeInch = effectiveManualScope || fmrMetrics.applicable_active_scope_inchdia || fmrAct.total_scope?.inchdia || summary?.total_inchdia || 0;
  const fmrIsoSheets = fmrMetrics.iso_sheets !== undefined ? fmrMetrics.iso_sheets : (fmrAct.latest_revision_received?.iso_count ?? fmrAct.total_scope?.iso_count ?? 0);

  // 3. Spoolgen Status - Purple (#8B5CF6)
  const spoolgenCompletedInch = spoolgenMetrics.completed_inchdia !== undefined 
    ? spoolgenMetrics.completed_inchdia 
    : (spoolgenAct.latest_revision_received?.inchdia ?? ((spoolgenAct.fresh?.inchdia || 0) + (spoolgenAct.revision?.inchdia || 0)));
  const spoolgenPct = capPct(calcProgPct(spoolgenCompletedInch) ?? spoolgenMetrics.percentage ?? null);
  const spoolgenScopeInch = effectiveManualScope || spoolgenMetrics.applicable_active_scope_inchdia || spoolgenAct.total_scope?.inchdia || summary?.total_inchdia || 0;
  const spoolgenIsoSheets = spoolgenMetrics.iso_sheets !== undefined ? spoolgenMetrics.iso_sheets : (spoolgenAct.latest_revision_received?.iso_count ?? spoolgenAct.total_scope?.iso_count ?? 0);

  // 4. Checking Status - Amber (#D97706)
  const checkingCompletedInch = checkingMetrics.completed_inchdia !== undefined 
    ? checkingMetrics.completed_inchdia 
    : (checkingAct.completed?.inchdia ?? (checkingAct.latest_revision_received?.inchdia ?? ((checkingAct.fresh?.inchdia || 0) + (checkingAct.revision?.inchdia || 0))));
  const checkingPct = capPct(calcProgPct(checkingCompletedInch) ?? checkingMetrics.percentage ?? null);
  const checkingScopeInch = effectiveManualScope || checkingMetrics.applicable_active_scope_inchdia || checkingAct.total_scope?.inchdia || summary?.total_inchdia || 0;
  const checkingIsoSheets = checkingMetrics.iso_sheets !== undefined ? checkingMetrics.iso_sheets : (checkingAct.completed?.iso_count ?? (checkingAct.latest_revision_received?.iso_count ?? checkingAct.total_scope?.iso_count ?? 0));

  // 5. EALPS Status - Green (#10B981)
  const ealpsCompletedInch = ealpsMetrics.completed_inchdia !== undefined 
    ? ealpsMetrics.completed_inchdia 
    : (ealpsAct.latest_revision_received?.inchdia ?? ((ealpsAct.fresh?.inchdia || 0) + (ealpsAct.revision?.inchdia || 0)));
  const ealpsPct = capPct(calcProgPct(ealpsCompletedInch) ?? ealpsMetrics.percentage ?? null);
  const ealpsScopeInch = effectiveManualScope || ealpsMetrics.applicable_active_scope_inchdia || ealpsAct.total_scope?.inchdia || summary?.total_inchdia || 0;
  const ealpsIsoSheets = ealpsMetrics.iso_sheets !== undefined ? ealpsMetrics.iso_sheets : (ealpsAct.latest_revision_received?.iso_count ?? ealpsAct.total_scope?.iso_count ?? 0);

  return (
    <div style={{ marginBottom: '28px' }}>
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: '16px'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <div style={{
            background: 'rgba(59, 130, 246, 0.1)',
            color: 'var(--primary-blue, #3B82F6)',
            padding: '6px',
            borderRadius: '8px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}>
            <PieIcon size={18} />
          </div>
          <div>
            <h3 style={{
              fontSize: '17px',
              fontWeight: 700,
              color: 'var(--text-primary, #1e293b)',
              margin: 0
            }}>
              Activity Progress (0-100% Scale per Activity)
            </h3>
            <p style={{
              fontSize: '12px',
              color: 'var(--text-muted, #64748b)',
              margin: '2px 0 0 0'
            }}>
              Clean donut progress visualization showing achievement against Overall Total Scope.
            </p>
          </div>
        </div>
      </div>

      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
        gap: '20px'
      }}>
        {/* 1. Received Engg LOTs (REL) - Orange / Gold */}
        <DonutProgressCard
          title="Received Engg LOTs (REL)"
          subtitle="Engineering Release Scope"
          icon={FileSpreadsheet}
          percentage={relPct}
          completedInchDia={relCompletedInch}
          scopeInchDia={relScopeInch}
          isoSheets={relIsoSheets}
          color="#F59E0B"
          statusLabel={relPct !== null ? `${formatPercentage(relPct, { decimals: 1 })} / 25%` : '-'}
        />

        {/* 2. Field Markup Received (FMR) - Blue */}
        <DonutProgressCard
          title="Field Markup Received"
          subtitle="Field Markup Tracking"
          icon={Tag}
          percentage={fmrPct}
          completedInchDia={fmrCompletedInch}
          scopeInchDia={fmrScopeInch}
          isoSheets={fmrIsoSheets}
          color="#2563EB"
          statusLabel={fmrPct !== null ? `${formatPercentage(fmrPct, { decimals: 1 })} / 25%` : '-'}
        />

        {/* 3. Spoolgen Status - Purple */}
        <DonutProgressCard
          title="Spoolgen Status"
          subtitle="Spoolgen Generation"
          icon={Zap}
          percentage={spoolgenPct}
          completedInchDia={spoolgenCompletedInch}
          scopeInchDia={spoolgenScopeInch}
          isoSheets={spoolgenIsoSheets}
          color="#8B5CF6"
          statusLabel={spoolgenPct !== null ? `${formatPercentage(spoolgenPct, { decimals: 1 })} / 25%` : '-'}
        />

        {/* 4. Checking Status - Amber */}
        <DonutProgressCard
          title="Checking Status"
          subtitle="Checking & QA Verification"
          icon={CheckSquare}
          percentage={checkingPct}
          completedInchDia={checkingCompletedInch}
          scopeInchDia={checkingScopeInch}
          isoSheets={checkingIsoSheets}
          color="#D97706"
          statusLabel={checkingPct !== null ? `${formatPercentage(checkingPct, { decimals: 1 })} / 25%` : '-'}
        />

        {/* 5. EALPS Status - Green */}
        <DonutProgressCard
          title="EALPS Status"
          subtitle="EALPS Upload & Verification"
          icon={CheckCircle2}
          percentage={ealpsPct}
          completedInchDia={ealpsCompletedInch}
          scopeInchDia={ealpsScopeInch}
          isoSheets={ealpsIsoSheets}
          color="#10B981"
          statusLabel={ealpsPct !== null ? `${formatPercentage(ealpsPct, { decimals: 1 })} / 25%` : '-'}
        />
      </div>
    </div>
  );
}
