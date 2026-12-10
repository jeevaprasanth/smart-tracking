import React, { useState, useEffect } from 'react';
import {
  Layers, FileSpreadsheet, Tag, Zap, CheckCircle2, TrendingUp, UploadCloud, Send
} from 'lucide-react';
import HexagonalActivityDashboard from './HexagonalActivityDashboard.jsx';
import CpscDashboardTable from './CpscDashboardTable.jsx';

export function formatWholeNumber(val) {
  if (val === undefined || val === null || isNaN(val)) return '-';
  return Math.round(Number(val)).toLocaleString('en-IN');
}

/**
 * Animated Number Count-Up (60fps requestAnimationFrame, 500-700ms easeOutCubic)
 */
export function AnimatedNumber({ value, duration = 650, decimals = 0, suffix = '' }) {
  const [displayValue, setDisplayValue] = useState(0);
  const targetNum = typeof value === 'number' ? value : parseFloat(String(value).replace(/[^0-9.]/g, '')) || 0;

  useEffect(() => {
    if (!targetNum || isNaN(targetNum)) {
      setDisplayValue(0);
      return;
    }
    let startTime = null;
    let animId = null;

    const animate = (timestamp) => {
      if (!startTime) startTime = timestamp;
      const progress = Math.min((timestamp - startTime) / duration, 1);
      const easeProgress = 1 - Math.pow(1 - progress, 3);
      setDisplayValue(easeProgress * targetNum);

      if (progress < 1) {
        animId = requestAnimationFrame(animate);
      } else {
        setDisplayValue(targetNum);
      }
    };

    animId = requestAnimationFrame(animate);
    return () => {
      if (animId) cancelAnimationFrame(animId);
    };
  }, [targetNum, duration]);

  if (value === undefined || value === null || value === '-' || isNaN(targetNum)) {
    return <span>-</span>;
  }
  if (targetNum === 0) {
    return <span>0{suffix}</span>;
  }

  const rawFormatted = decimals > 0
    ? displayValue.toFixed(decimals)
    : Math.round(displayValue).toLocaleString('en-IN');
  const formatted = decimals > 0 && Number(rawFormatted) % 1 === 0
    ? String(Number(rawFormatted))
    : rawFormatted;

  return <span>{formatted}{suffix}</span>;
}

export default function KpiCards({
  totalScope,
  activities,
  projectName,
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
  // Extract activity inchdia safely
  const getActivityInchDia = (actKey, aliases = []) => {
    let act = activities?.[actKey];
    if (!act && aliases.length > 0) {
      for (const a of aliases) {
        if (activities?.[a]) { act = activities[a]; break; }
      }
    }
    if (!act || act.is_available === false) return null;
    const list = act.ag_ug_breakdown || [];
    let total = 0;
    for (const item of list) {
      const f = Number(item.fresh?.inchdia || 0);
      const r = Number(item.revision?.inchdia || 0);
      total += (f + r);
    }
    return total;
  };

  const relInch = getActivityInchDia('rel', ['rel_received', 'engineering_received']);
  const fmrInch = getActivityInchDia('fmr', ['field_markup']);
  const spoolgenInch = getActivityInchDia('spoolgen_status', ['spoolgen', 'autospool', 'spooling']);
  const checkingInch = getActivityInchDia('checking_status', ['checking']);
  const ealpsInch = getActivityInchDia('ealps_status', ['ealps']);
  const issuedInch = getActivityInchDia('issued_status', ['issued']);

  // Authoritative Single Source of Truth for Scope:
  // Priority:
  // 1. Manual Scope Override (if saved by Admin)
  // 2. Excel Overall Scope (from Excel Main Sheet: AG + UG)
  // 3. Otherwise: null (display '-')
  // DO NOT use Engineering Released, REL, or activity totals as Scope.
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

  // Overall Project Progress (Average across available activities w.r.t Target Scope, capped at 100.0%)
  // Matches Center Hexagon & backend data_processor overall_project_progress logic
  let overallAvgPct = null;
  if (totalScopeNum !== null && totalScopeNum > 0) {
    const actInches = [relInch, fmrInch, spoolgenInch, checkingInch, ealpsInch, issuedInch].filter(x => x !== null);
    if (actInches.length > 0) {
      const sumPct = actInches.reduce((acc, inch) => acc + Math.min((inch / totalScopeNum) * 100.0, 100.0), 0);
      overallAvgPct = Math.min(sumPct / actInches.length, 100.0);
    }
  }

  return (
    <div style={{ width: '100%' }}>
      {/* 8 Executive Colorful Gradient KPI Cards */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
        gap: '14px',
        marginBottom: '24px'
      }}>
        {/* Card 1: Total Project Scope (Purple Gradient) */}
        <div className="colorful-kpi-card kpi-gradient-purple kpi-stagger-1">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
            <span style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.6px', opacity: 0.9 }}>
              Total Scope
            </span>
            <div className="colorful-icon-box colorful-icon-box-white" style={{ width: '34px', height: '34px' }}>
              <Layers size={17} />
            </div>
          </div>
          <div>
            <div style={{ fontSize: '24px', fontWeight: 800, lineHeight: 1.15, letterSpacing: '-0.5px' }}>
              {totalScopeNum !== null ? <AnimatedNumber value={totalScopeNum} /> : '-'}
            </div>
            <span style={{ fontSize: '11px', opacity: 0.85, marginTop: '3px', display: 'block' }}>
              AG + UG Target Scope
            </span>
          </div>
        </div>

        {/* Card 2: REL Completed (Blue Gradient) */}
        <div className="colorful-kpi-card kpi-gradient-blue kpi-stagger-2">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
            <span style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.6px', opacity: 0.9 }}>
              REL Received
            </span>
            <div className="colorful-icon-box colorful-icon-box-white" style={{ width: '34px', height: '34px' }}>
              <FileSpreadsheet size={17} />
            </div>
          </div>
          <div>
            <div style={{ fontSize: '24px', fontWeight: 800, lineHeight: 1.15, letterSpacing: '-0.5px' }}>
              {relInch !== null ? <AnimatedNumber value={relInch} /> : '-'}
            </div>
            <span style={{ fontSize: '11px', opacity: 0.85, marginTop: '3px', display: 'block' }}>
              Engineering LOTs
            </span>
          </div>
        </div>

        {/* Card 3: Field Markup (Orange Gradient) */}
        <div className="colorful-kpi-card kpi-gradient-orange kpi-stagger-3">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
            <span style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.6px', opacity: 0.9 }}>
              Field Markup
            </span>
            <div className="colorful-icon-box colorful-icon-box-white" style={{ width: '34px', height: '34px' }}>
              <Tag size={17} />
            </div>
          </div>
          <div>
            <div style={{ fontSize: '24px', fontWeight: 800, lineHeight: 1.15, letterSpacing: '-0.5px' }}>
              {fmrInch !== null ? <AnimatedNumber value={fmrInch} /> : '-'}
            </div>
            <span style={{ fontSize: '11px', opacity: 0.85, marginTop: '3px', display: 'block' }}>
              FMR Processed
            </span>
          </div>
        </div>

        {/* Card 4: Spoolgen Completed (Cyan Gradient) */}
        <div className="colorful-kpi-card kpi-gradient-cyan kpi-stagger-4">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
            <span style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.6px', opacity: 0.9 }}>
              Spoolgen
            </span>
            <div className="colorful-icon-box colorful-icon-box-white" style={{ width: '34px', height: '34px' }}>
              <Zap size={17} />
            </div>
          </div>
          <div>
            <div style={{ fontSize: '24px', fontWeight: 800, lineHeight: 1.15, letterSpacing: '-0.5px' }}>
              {spoolgenInch !== null ? <AnimatedNumber value={spoolgenInch} /> : '-'}
            </div>
            <span style={{ fontSize: '11px', opacity: 0.85, marginTop: '3px', display: 'block' }}>
              Spooling Completed
            </span>
          </div>
        </div>

        {/* Card 5: Checking Completed (Indigo/Violet Gradient) */}
        <div className="colorful-kpi-card kpi-gradient-purple kpi-stagger-5" style={{ background: 'linear-gradient(135deg, #6366F1 0%, #8B5CF6 100%)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
            <span style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.6px', opacity: 0.9 }}>
              Checking
            </span>
            <div className="colorful-icon-box colorful-icon-box-white" style={{ width: '34px', height: '34px' }}>
              <CheckCircle2 size={17} />
            </div>
          </div>
          <div>
            <div style={{ fontSize: '24px', fontWeight: 800, lineHeight: 1.15, letterSpacing: '-0.5px' }}>
              {checkingInch !== null ? <AnimatedNumber value={checkingInch} /> : '-'}
            </div>
            <span style={{ fontSize: '11px', opacity: 0.85, marginTop: '3px', display: 'block' }}>
              QC Verified
            </span>
          </div>
        </div>

        {/* Card 6: eALPS Upload (Sky/Blue Gradient) */}
        <div className="colorful-kpi-card kpi-gradient-cyan kpi-stagger-6" style={{ background: 'linear-gradient(135deg, #0284C7 0%, #0EA5E9 100%)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
            <span style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.6px', opacity: 0.9 }}>
              eALPS
            </span>
            <div className="colorful-icon-box colorful-icon-box-white" style={{ width: '34px', height: '34px' }}>
              <UploadCloud size={17} />
            </div>
          </div>
          <div>
            <div style={{ fontSize: '24px', fontWeight: 800, lineHeight: 1.15, letterSpacing: '-0.5px' }}>
              {ealpsInch !== null ? <AnimatedNumber value={ealpsInch} /> : '-'}
            </div>
            <span style={{ fontSize: '11px', opacity: 0.85, marginTop: '3px', display: 'block' }}>
              Uploaded to eALPS
            </span>
          </div>
        </div>

        {/* Card 7: Issued Status (Pink/Magenta Gradient) */}
        <div className="colorful-kpi-card kpi-stagger-7" style={{ background: 'linear-gradient(135deg, #D946EF 0%, #EC4899 100%)' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
            <span style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.6px', opacity: 0.9 }}>
              Issued
            </span>
            <div className="colorful-icon-box colorful-icon-box-white" style={{ width: '34px', height: '34px' }}>
              <Send size={17} />
            </div>
          </div>
          <div>
            <div style={{ fontSize: '24px', fontWeight: 800, lineHeight: 1.15, letterSpacing: '-0.5px' }}>
              {issuedInch !== null ? <AnimatedNumber value={issuedInch} /> : '-'}
            </div>
            <span style={{ fontSize: '11px', opacity: 0.85, marginTop: '3px', display: 'block' }}>
              ISOs Issued
            </span>
          </div>
        </div>

        {/* Card 8: Overall Progress (Green Gradient) */}
        <div className="colorful-kpi-card kpi-gradient-green kpi-stagger-8">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
            <span style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.6px', opacity: 0.9 }}>
              Overall Progress
            </span>
            <div className="colorful-icon-box colorful-icon-box-white" style={{ width: '34px', height: '34px' }}>
              <TrendingUp size={17} />
            </div>
          </div>
          <div>
            <div style={{ fontSize: '24px', fontWeight: 800, lineHeight: 1.15, letterSpacing: '-0.5px' }}>
              {overallAvgPct !== null ? <AnimatedNumber value={overallAvgPct} decimals={1} suffix="%" /> : (totalScopeNum ? '0%' : 'N/A')}
            </div>
            <span style={{ fontSize: '11px', opacity: 0.85, marginTop: '3px', display: 'block' }}>
              w.r.t Target Scope
            </span>
          </div>
        </div>
      </div>

      {/* 2. SPOOLING PROGRESS TABLE (Directly below 8 KPI Cards) */}
      <CpscDashboardTable
        projectName={projectName}
        activities={activities}
        totalScope={totalScope}
        manualAgScope={manualAgScope}
        manualUgScope={manualUgScope}
        manualTotalScope={manualTotalScope}
        excelAgScope={excelAgScope}
        excelUgScope={excelUgScope}
        excelTotalScope={excelTotalScope}
        effectiveAgScope={effectiveAgScope}
        effectiveUgScope={effectiveUgScope}
        effectiveTotalScope={effectiveTotalScope}
        isManualOverride={isManualOverride}
        onSaveManualScope={onSaveManualScope}
        onResetManualScope={onResetManualScope}
        isAdmin={isAdmin}
        theme={theme}
      />

      {/* 3. OVERALL ACTIVITY PROGRESS: Hexagon Chart (Left 48%) + Permanent Activity Details (Right 52%) */}
      <HexagonalActivityDashboard
        projectName={projectName}
        activities={activities}
        totalScope={totalScope}
        manualAgScope={manualAgScope}
        manualUgScope={manualUgScope}
        manualTotalScope={manualTotalScope}
        excelAgScope={excelAgScope}
        excelUgScope={excelUgScope}
        excelTotalScope={excelTotalScope}
        effectiveAgScope={effectiveAgScope}
        effectiveUgScope={effectiveUgScope}
        effectiveTotalScope={effectiveTotalScope}
        isManualOverride={isManualOverride}
        onSaveManualScope={onSaveManualScope}
        onResetManualScope={onResetManualScope}
        isAdmin={isAdmin}
        theme={theme}
      />
    </div>
  );
}
