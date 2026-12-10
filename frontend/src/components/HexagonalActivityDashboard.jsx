import React, { useState, useMemo, useRef } from 'react';
import { getCurrentFormattedDate } from '../utils/dateTime.js';
import {
  Hexagon,
  Calendar,
  BarChart2,
  Edit2
} from 'lucide-react';
import EditScopeModal from './EditScopeModal.jsx';
import { formatPercentage } from '../utils/formatters.js';

export function formatIndianNumber(val, decimals = 0) {
  if (val === undefined || val === null || val === '') return '-';
  const s = String(val).trim().toLowerCase();
  if (['none', 'null', 'undefined', 'nan', '-', '--', '---', 'n/a', '(blank)'].includes(s)) return '-';
  const num = Number(val);
  if (isNaN(num)) return '-';
  if (num === 0) return '0';
  if (decimals === 0) {
    return Math.round(num).toLocaleString('en-IN');
  }
  return num.toLocaleString('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  });
}

// 6 Outer Activities arranged clockwise starting from Top (angles -90°, -30°, 30°, 90°, 150°, 210°)
const ACTIVITY_CONFIGS = [
  {
    key: 'rel',
    name: 'Engg Received',
    displayName: 'ENGG RECEIVED',
    fullName: 'Received Engg LOTs (REL)',
    aliases: ['rel', 'rel_received', 'engineering_received'],
    colorName: 'Blue',
    indicatorColor: '#4169E1',
    angleDeg: -90, // TOP
    theme: {
      gradientStart: '#3B82F6',
      gradientMid: '#2563EB',
      gradientEnd: '#1D4ED8',
      darkBase: '#1E3A8A',
      strokeHighlight: '#93C5FD',
      badgeBg: 'rgba(219, 234, 254, 0.22)',
      badgeBorder: 'rgba(147, 197, 253, 0.4)',
      badgeText: '#DBEAFE',
      glow: 'rgba(59, 130, 246, 0.55)',
      accent: '#4169E1'
    }
  },
  {
    key: 'fmr',
    name: 'Field Markup',
    displayName: 'FIELD MARKUP',
    fullName: 'Field Markup Received (FMR)',
    aliases: ['fmr', 'field_markup'],
    colorName: 'Orange',
    indicatorColor: '#FF7A32',
    angleDeg: -30, // TOP RIGHT
    theme: {
      gradientStart: '#FB923C',
      gradientMid: '#F97316',
      gradientEnd: '#EA580C',
      darkBase: '#9A3412',
      strokeHighlight: '#FDBA74',
      badgeBg: 'rgba(255, 237, 213, 0.22)',
      badgeBorder: 'rgba(253, 186, 116, 0.4)',
      badgeText: '#FFEDD5',
      glow: 'rgba(249, 115, 22, 0.55)',
      accent: '#FF7A32'
    }
  },
  {
    key: 'spoolgen',
    name: 'Spooling',
    displayName: 'SPOOLING',
    fullName: 'Spoolgen Completed',
    aliases: ['spoolgen', 'spoolgen_status', 'autospool', 'spooling'],
    colorName: 'Cyan',
    indicatorColor: '#20B8D4',
    angleDeg: 30, // RIGHT / BOTTOM RIGHT
    theme: {
      gradientStart: '#22D3EE',
      gradientMid: '#06B6D4',
      gradientEnd: '#0891B2',
      darkBase: '#155E75',
      strokeHighlight: '#67E8F9',
      badgeBg: 'rgba(207, 250, 254, 0.22)',
      badgeBorder: 'rgba(103, 232, 249, 0.4)',
      badgeText: '#CFFAFE',
      glow: 'rgba(6, 182, 212, 0.55)',
      accent: '#20B8D4'
    }
  },
  {
    key: 'checking',
    name: 'Checking',
    displayName: 'CHECKING',
    fullName: 'Checking Completed',
    aliases: ['checking', 'checking_status'],
    colorName: 'Purple',
    indicatorColor: '#8B3FE8',
    angleDeg: 90, // BOTTOM
    theme: {
      gradientStart: '#A855F7',
      gradientMid: '#7C3AED',
      gradientEnd: '#5B21B6',
      darkBase: '#3B0764',
      strokeHighlight: '#C084FC',
      badgeBg: 'rgba(243, 232, 255, 0.22)',
      badgeBorder: 'rgba(192, 132, 252, 0.4)',
      badgeText: '#F3E8FF',
      glow: 'rgba(124, 58, 237, 0.55)',
      accent: '#8B3FE8'
    }
  },
  {
    key: 'ealps',
    name: 'eALPS',
    displayName: 'eALPS',
    fullName: 'eALPS Upload Completed',
    aliases: ['ealps', 'ealps_status'],
    colorName: 'Light Blue',
    indicatorColor: '#258FD0',
    angleDeg: 150, // BOTTOM LEFT
    theme: {
      gradientStart: '#38BDF8',
      gradientMid: '#0284C7',
      gradientEnd: '#0369A1',
      darkBase: '#075985',
      strokeHighlight: '#7DD3FC',
      badgeBg: 'rgba(224, 242, 254, 0.22)',
      badgeBorder: 'rgba(125, 211, 252, 0.4)',
      badgeText: '#E0F2FE',
      glow: 'rgba(14, 165, 233, 0.55)',
      accent: '#258FD0'
    }
  },
  {
    key: 'issued',
    name: 'ISO Issued',
    displayName: 'ISO ISSUED',
    fullName: 'Issued to Site Status',
    aliases: ['issued', 'issued_status'],
    colorName: 'Pink / Violet',
    indicatorColor: '#EC4899',
    angleDeg: 210, // TOP LEFT / LEFT
    theme: {
      gradientStart: '#F472B6',
      gradientMid: '#EC4899',
      gradientEnd: '#BE185D',
      darkBase: '#831843',
      strokeHighlight: '#F9A8D4',
      badgeBg: 'rgba(253, 242, 248, 0.22)',
      badgeBorder: 'rgba(244, 114, 182, 0.4)',
      badgeText: '#FDF2F8',
      glow: 'rgba(236, 72, 153, 0.55)',
      accent: '#EC4899'
    }
  }
];

const CENTER_THEME = {
  gradientStart: '#34D399',
  gradientMid: '#10B981',
  gradientEnd: '#047857',
  darkBase: '#064E3B',
  strokeHighlight: '#A7F3D0',
  badgeBg: 'rgba(209, 250, 229, 0.25)',
  badgeBorder: 'rgba(110, 231, 183, 0.45)',
  badgeText: '#D1FAE5',
  glow: 'rgba(16, 185, 129, 0.65)',
  accent: '#10B981',
  indicatorColor: '#10B981'
};

// Permanent Activity Card Soft Gradient & Border Themes (Light & Dark Mode)
const ACTIVITY_CARD_THEMES = {
  rel: {
    color: '#2563EB',
    name: 'Engg Received',
    fullName: 'Received Engg LOTs (REL)',
    lightBg: '#EFF6FF',
    darkBg: 'rgba(37, 99, 235, 0.12)',
    borderLight: '#BFDBFE',
    borderDark: 'rgba(37, 99, 235, 0.35)',
    bg: 'linear-gradient(135deg, rgba(37, 99, 235, 0.08), rgba(37, 99, 235, 0.02))',
    darkBaseBg: 'linear-gradient(135deg, rgba(37, 99, 235, 0.16), rgba(37, 99, 235, 0.05))',
    border: '1px solid rgba(37, 99, 235, 0.30)',
    borderHover: '1.5px solid rgba(37, 99, 235, 0.85)',
    badgeBg: '#2563EB',
    badgeText: '#FFFFFF',
    shadowHover: '0 4px 14px rgba(37, 99, 235, 0.22)'
  },
  fmr: {
    color: '#EA580C',
    name: 'Field Markup',
    fullName: 'Field Markup Received (FMR)',
    lightBg: '#FFF7ED',
    darkBg: 'rgba(234, 88, 12, 0.12)',
    borderLight: '#FED7AA',
    borderDark: 'rgba(234, 88, 12, 0.35)',
    bg: 'linear-gradient(135deg, rgba(234, 88, 12, 0.08), rgba(234, 88, 12, 0.02))',
    darkBaseBg: 'linear-gradient(135deg, rgba(234, 88, 12, 0.16), rgba(234, 88, 12, 0.05))',
    border: '1px solid rgba(234, 88, 12, 0.30)',
    borderHover: '1.5px solid rgba(234, 88, 12, 0.85)',
    badgeBg: '#EA580C',
    badgeText: '#FFFFFF',
    shadowHover: '0 4px 14px rgba(234, 88, 12, 0.22)'
  },
  spoolgen: {
    color: '#0891B2',
    name: 'Spooling',
    fullName: 'Spoolgen Completed',
    lightBg: '#ECFEFF',
    darkBg: 'rgba(8, 145, 178, 0.12)',
    borderLight: '#BAE6FD',
    borderDark: 'rgba(8, 145, 178, 0.35)',
    bg: 'linear-gradient(135deg, rgba(8, 145, 178, 0.08), rgba(8, 145, 178, 0.02))',
    darkBaseBg: 'linear-gradient(135deg, rgba(8, 145, 178, 0.16), rgba(8, 145, 178, 0.05))',
    border: '1px solid rgba(8, 145, 178, 0.30)',
    borderHover: '1.5px solid rgba(8, 145, 178, 0.85)',
    badgeBg: '#0891B2',
    badgeText: '#FFFFFF',
    shadowHover: '0 4px 14px rgba(8, 145, 178, 0.22)'
  },
  checking: {
    color: '#7C3AED',
    name: 'Checking',
    fullName: 'Checking Completed',
    lightBg: '#F5F3FF',
    darkBg: 'rgba(124, 58, 237, 0.12)',
    borderLight: '#DDD6FE',
    borderDark: 'rgba(124, 58, 237, 0.35)',
    bg: 'linear-gradient(135deg, rgba(124, 58, 237, 0.08), rgba(124, 58, 237, 0.02))',
    darkBaseBg: 'linear-gradient(135deg, rgba(124, 58, 237, 0.16), rgba(124, 58, 237, 0.05))',
    border: '1px solid rgba(124, 58, 237, 0.30)',
    borderHover: '1.5px solid rgba(124, 58, 237, 0.85)',
    badgeBg: '#7C3AED',
    badgeText: '#FFFFFF',
    shadowHover: '0 4px 14px rgba(124, 58, 237, 0.22)'
  },
  ealps: {
    color: '#0284C7',
    name: 'eALPS',
    fullName: 'eALPS Upload Completed',
    lightBg: '#F0F9FF',
    darkBg: 'rgba(2, 132, 199, 0.12)',
    borderLight: '#BAE6FD',
    borderDark: 'rgba(2, 132, 199, 0.35)',
    bg: 'linear-gradient(135deg, rgba(2, 132, 199, 0.08), rgba(2, 132, 199, 0.02))',
    darkBaseBg: 'linear-gradient(135deg, rgba(2, 132, 199, 0.16), rgba(2, 132, 199, 0.05))',
    border: '1px solid rgba(2, 132, 199, 0.30)',
    borderHover: '1.5px solid rgba(2, 132, 199, 0.85)',
    badgeBg: '#0284C7',
    badgeText: '#FFFFFF',
    shadowHover: '0 4px 14px rgba(2, 132, 199, 0.22)'
  },
  issued: {
    color: '#DB2777',
    name: 'ISO Issued',
    fullName: 'Issued to Site Status',
    lightBg: '#FDF2F8',
    darkBg: 'rgba(219, 39, 119, 0.12)',
    borderLight: '#FBCFE8',
    borderDark: 'rgba(219, 39, 119, 0.35)',
    bg: 'linear-gradient(135deg, rgba(219, 39, 119, 0.08), rgba(219, 39, 119, 0.02))',
    darkBaseBg: 'linear-gradient(135deg, rgba(219, 39, 119, 0.16), rgba(219, 39, 119, 0.05))',
    border: '1px solid rgba(219, 39, 119, 0.30)',
    borderHover: '1.5px solid rgba(219, 39, 119, 0.85)',
    badgeBg: '#DB2777',
    badgeText: '#FFFFFF',
    shadowHover: '0 4px 14px rgba(219, 39, 119, 0.22)'
  },
  overall: {
    color: '#059669',
    name: 'Overall Progress',
    fullName: 'Project Total Scope & Progress',
    lightBg: '#F0FDF4',
    darkBg: 'rgba(5, 150, 105, 0.12)',
    borderLight: '#BBF7D0',
    borderDark: 'rgba(5, 150, 105, 0.35)',
    bg: 'linear-gradient(135deg, rgba(5, 150, 105, 0.08), rgba(5, 150, 105, 0.02))',
    darkBaseBg: 'linear-gradient(135deg, rgba(5, 150, 105, 0.16), rgba(5, 150, 105, 0.05))',
    border: '1px solid rgba(5, 150, 105, 0.30)',
    borderHover: '1.5px solid rgba(5, 150, 105, 0.85)',
    badgeBg: '#059669',
    badgeText: '#FFFFFF',
    shadowHover: '0 4px 14px rgba(5, 150, 105, 0.22)'
  }
};

// Generates regular Pointy-Top Hexagon SVG vertices
function getHexPoints(cx, cy, r) {
  const pts = [];
  for (let i = 0; i < 6; i++) {
    const angleRad = ((-90 + i * 60) * Math.PI) / 180;
    pts.push(`${(cx + r * Math.cos(angleRad)).toFixed(1)},${(cy + r * Math.sin(angleRad)).toFixed(1)}`);
  }
  return pts.join(' ');
}

// Generates curved 3D glass gloss reflection path over the top half of the hexagon
function getHexGlossPath(cx, cy, r) {
  const pLeftX = (cx - r * 0.866).toFixed(1);
  const pLeftY = (cy - r * 0.5).toFixed(1);
  const pTopX = cx.toFixed(1);
  const pTopY = (cy - r).toFixed(1);
  const pRightX = (cx + r * 0.866).toFixed(1);
  const pRightY = (cy - r * 0.5).toFixed(1);
  const pControlX = cx.toFixed(1);
  const pControlY = (cy - r * 0.04).toFixed(1);

  return `M ${pLeftX} ${pLeftY} L ${pTopX} ${pTopY} L ${pRightX} ${pRightY} Q ${pControlX} ${pControlY} ${pLeftX} ${pLeftY} Z`;
}

export default function HexagonalActivityDashboard({
  activities,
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
  projectName = 'Project',
  totalScope = null,
  theme = 'light'
}) {
  const isDark = theme === 'dark';
  const svgContainerRef = useRef(null);
  const [hoveredHexKey, setHoveredHexKey] = useState(null);
  const [selectedKey, setSelectedKey] = useState(null);
  const [centerDisplayMode, setCenterDisplayMode] = useState('progress'); // 'progress' | 'scope'
  const [isScopeModalOpen, setIsScopeModalOpen] = useState(false);

  // Authoritative Single Source of Truth for Scope
  const hasManualOverride = isManualOverride || (
    (manualAgScope !== null && manualAgScope !== undefined && Number(manualAgScope) >= 0) ||
    (manualUgScope !== null && manualUgScope !== undefined && Number(manualUgScope) >= 0) ||
    (manualTotalScope !== null && manualTotalScope !== undefined && Number(manualTotalScope) > 0)
  );

  let resolvedTotal = effectiveTotalScope !== undefined && effectiveTotalScope !== null
    ? effectiveTotalScope
    : (hasManualOverride ? manualTotalScope : (excelTotalScope ?? null));

  if (resolvedTotal === null && (effectiveAgScope !== null || effectiveUgScope !== null || manualAgScope !== null || manualUgScope !== null || excelAgScope !== null || excelUgScope !== null)) {
    const ag = effectiveAgScope ?? (hasManualOverride ? manualAgScope : excelAgScope);
    const ug = effectiveUgScope ?? (hasManualOverride ? manualUgScope : excelUgScope);
    if (ag !== null || ug !== null) {
      resolvedTotal = (Number(ag) || 0) + (Number(ug) || 0);
    }
  }

  const hasScope = resolvedTotal !== null && resolvedTotal !== undefined && Number(resolvedTotal) > 0;
  const numManualScope = hasScope ? Number(resolvedTotal) : 0;
  const effectiveScopeInchDia = numManualScope;

  // Extract metrics for each activity guaranteeing exact parity across Top KPI, Hexagon & Permanent Details
  const getActivityMetrics = (cfg) => {
    let act = activities?.[cfg.key];
    if (!act && cfg.aliases) {
      for (const alias of cfg.aliases) {
        if (activities?.[alias]) {
          act = activities[alias];
          break;
        }
      }
    }

    const isAvailable = act?.is_available !== false;
    if (!isAvailable) {
      return {
        is_available: false,
        iso_sheets: null,
        inchdia: null,
        tableCombinedInch: null,
        tableInchProgress: null,
        freshInch: null,
        freshIso: null,
        revInch: null,
        revIso: null,
        voidInch: null,
        voidIso: null,
        delInch: null,
        delIso: null
      };
    }

    const agUgList = act?.ag_ug_breakdown || [];
    const ug = agUgList.find(x => String(x.ag_ug || '').toUpperCase() === 'UG') || {
      fresh: { iso_count: 0, inchdia: 0 },
      revision: { iso_count: 0, inchdia: 0 },
      void: { iso_count: 0, inchdia: 0 },
      void_deleted: { iso_count: 0, inchdia: 0 },
      deleted: { iso_count: 0, inchdia: 0 }
    };
    const ag = agUgList.find(x => String(x.ag_ug || '').toUpperCase() === 'AG') || {
      fresh: { iso_count: 0, inchdia: 0 },
      revision: { iso_count: 0, inchdia: 0 },
      void: { iso_count: 0, inchdia: 0 },
      void_deleted: { iso_count: 0, inchdia: 0 },
      deleted: { iso_count: 0, inchdia: 0 }
    };

    const freshIso = (Number(ug.fresh?.iso_count) || 0) + (Number(ag.fresh?.iso_count) || 0);
    const freshInch = (Number(ug.fresh?.inchdia) || 0) + (Number(ag.fresh?.inchdia) || 0);

    const revIso = (Number(ug.revision?.iso_count) || 0) + (Number(ag.revision?.iso_count) || 0);
    const revInch = (Number(ug.revision?.inchdia) || 0) + (Number(ag.revision?.inchdia) || 0);

    const voidIso = (Number(ug.void?.iso_count) || Number(ug.void_deleted?.iso_count) || 0) +
                    (Number(ag.void?.iso_count) || Number(ag.void_deleted?.iso_count) || 0);
    const voidInch = (Number(ug.void?.inchdia) || Number(ug.void_deleted?.inchdia) || 0) +
                     (Number(ag.void?.inchdia) || Number(ag.void_deleted?.inchdia) || 0);

    const delIso = (Number(ug.deleted?.iso_count) || 0) + (Number(ag.deleted?.iso_count) || 0);
    const delInch = (Number(ug.deleted?.inchdia) || 0) + (Number(ag.deleted?.inchdia) || 0);

    // Exact Table Total InchDia (AG + UG Fresh + Revision)
    let tableCombinedInch = freshInch + revInch;
    let tableCombinedIso = freshIso + revIso;

    if (agUgList.length === 0 && act.latest_revision_received) {
      tableCombinedInch = Number(act.latest_revision_received.inchdia || 0);
      tableCombinedIso = Number(act.latest_revision_received.iso_count || 0);
    }

    // EXACT InchDia Progress % w.r.t Overall Target Scope
    const rawTableInchProgress = hasScope && numManualScope > 0
      ? (tableCombinedInch / numManualScope) * 100.0
      : null;
    const tableInchProgress = rawTableInchProgress !== null
      ? Math.min(rawTableInchProgress, 100.0)
      : null;

    return {
      is_available: true,
      iso_sheets: tableCombinedIso,
      inchdia: tableCombinedInch,
      tableCombinedInch,
      tableInchProgress,
      freshInch,
      freshIso,
      revInch,
      revIso,
      voidInch,
      voidIso,
      delInch,
      delIso
    };
  };

  // Compile metrics for all 6 surrounding activities
  const outerHexagons = useMemo(() => {
    return ACTIVITY_CONFIGS.map(cfg => {
      const metrics = getActivityMetrics(cfg);
      return {
        ...cfg,
        ...metrics
      };
    });
  }, [activities, resolvedTotal, hasScope, numManualScope]);

  // Overall Project Progress (Average of available outer activities capped at 100%)
  const availableOuterWithProgress = outerHexagons.filter(s => s.is_available && s.tableInchProgress !== null);
  const totalProgressSum = availableOuterWithProgress.reduce((acc, curr) => acc + (curr.tableInchProgress || 0), 0);
  const rawAvgOverallProgress = availableOuterWithProgress.length > 0
    ? (totalProgressSum / availableOuterWithProgress.length)
    : null;
  const avgOverallProgress = rawAvgOverallProgress !== null
    ? formatPercentage(Math.min(rawAvgOverallProgress, 100.0), { decimals: 1, includeSymbol: false })
    : null;

  const totalIsoSheetsCount = outerHexagons.reduce((acc, h) => acc + (h.iso_sheets || 0), 0);

  // Compile items for the Permanent Activity Details list (all 6 activities + Overall Progress)
  const detailsList = useMemo(() => {
    const list = outerHexagons.map(hex => ({
      key: hex.key,
      name: hex.name,
      fullName: hex.fullName,
      indicatorColor: hex.indicatorColor || hex.theme.accent,
      inchdia: hex.inchdia,
      iso_sheets: hex.iso_sheets,
      progress: hex.tableInchProgress,
      is_available: hex.is_available,
      freshInch: hex.freshInch,
      freshIso: hex.freshIso,
      revInch: hex.revInch,
      revIso: hex.revIso,
      voidInch: hex.voidInch,
      voidIso: hex.voidIso,
      delInch: hex.delInch,
      delIso: hex.delIso,
      isOverall: false
    }));

    list.push({
      key: 'overall',
      name: 'Overall Progress',
      fullName: 'Project Total Scope & Progress',
      indicatorColor: '#059669',
      inchdia: effectiveScopeInchDia,
      iso_sheets: totalIsoSheetsCount,
      progress: avgOverallProgress !== null ? Number(avgOverallProgress) : null,
      is_available: true,
      freshInch: null,
      freshIso: null,
      revInch: null,
      revIso: null,
      voidInch: null,
      voidIso: null,
      delInch: null,
      delIso: null,
      isOverall: true
    });

    return list;
  }, [outerHexagons, effectiveScopeInchDia, totalIsoSheetsCount, avgOverallProgress]);

  // SVG Layout Geometry Constants (viewBox: 0 0 840 920 - enlarged and centered cluster)
  const SVG_WIDTH = 840;
  const SVG_HEIGHT = 920;
  const CX = 420;
  const CY = 460;
  const R_CENTER = 162; // Center Hexagon Radius (Largest)
  const R_OUTER = 126;  // Surrounding Hexagons Radius
  const DIST_CENTER_TO_OUTER = 312; // Center-to-center distance

  // Calculate coordinates for surrounding hexagons
  const outerHexCoords = useMemo(() => {
    return outerHexagons.map((hex) => {
      const rad = (hex.angleDeg * Math.PI) / 180;
      const x = CX + DIST_CENTER_TO_OUTER * Math.cos(rad);
      const y = CY + DIST_CENTER_TO_OUTER * Math.sin(rad);
      return {
        ...hex,
        x: Math.round(x),
        y: Math.round(y)
      };
    });
  }, [outerHexagons]);

  return (
    <div
      style={{
        background: isDark ? '#0F172A' : '#FFFFFF',
        border: `1.5px solid ${isDark ? '#334155' : '#BAE6FD'}`,
        borderRadius: '20px',
        padding: '20px 24px',
        boxShadow: isDark
          ? '0 10px 30px -5px rgba(0, 0, 0, 0.45)'
          : '0 10px 30px -5px rgba(2, 132, 199, 0.08)',
        marginBottom: '28px',
        position: 'relative',
        userSelect: 'none'
      }}
    >
      <style>{`
        @keyframes hexFadeInScale {
          from {
            opacity: 0;
            transform: scale(0.97);
          }
          to {
            opacity: 1;
            transform: scale(1);
          }
        }
        @keyframes detailsStaggerFade {
          from {
            opacity: 0;
            transform: translateY(6px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
        .hex-cluster-animated {
          animation: hexFadeInScale 0.4s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }
        .detail-card-animated {
          animation: detailsStaggerFade 0.35s cubic-bezier(0.16, 1, 0.3, 1) both;
        }
        .overall-activity-2part-grid {
          display: grid;
          grid-template-columns: 1fr;
          gap: 20px;
          align-items: stretch;
          width: 100%;
        }
        @media (min-width: 1080px) {
          .overall-activity-2part-grid {
            grid-template-columns: 48fr 52fr;
            gap: 22px;
          }
        }
        .permanent-activities-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 10px 12px;
        }
        @media (max-width: 680px) {
          .permanent-activities-grid {
            grid-template-columns: 1fr !important;
          }
        }
      `}</style>

      {/* =========================================================================
          OVERALL ACTIVITY PROGRESS HEADER BAR
          ========================================================================= */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '14px',
        marginBottom: '20px',
        paddingBottom: '16px',
        borderBottom: `1px solid ${isDark ? '#1E293B' : '#E2E8F0'}`
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{
            width: '42px',
            height: '42px',
            borderRadius: '12px',
            background: 'linear-gradient(135deg, #10B981 0%, #059669 100%)',
            color: '#FFFFFF',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 4px 12px rgba(16, 185, 129, 0.35)'
          }}>
            <Hexagon size={22} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '9px' }}>
              <h3 style={{
                fontSize: '18px',
                fontWeight: 800,
                color: isDark ? '#FFFFFF' : '#0F172A',
                margin: 0,
                letterSpacing: '-0.3px'
              }}>
                Overall Activity Progress
              </h3>
              {projectName && (
                <span
                  style={{
                    fontSize: '12px',
                    fontWeight: 700,
                    padding: '2px 8px',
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
            
          </div>
        </div>

        {/* Action Controls & Metric Switcher */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          {/* Admin Edit Scope Button */}
          {isAdmin && (
            <button
              type="button"
              onClick={() => setIsScopeModalOpen(true)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                background: 'var(--gradient-primary)',
                color: '#FFFFFF',
                border: 'none',
                borderRadius: '8px',
                padding: '6px 14px',
                fontSize: '12px',
                fontWeight: 700,
                cursor: 'pointer',
                boxShadow: '0 2px 8px rgba(6, 182, 212, 0.35)',
                transition: 'all 0.18s ease'
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.transform = 'translateY(-1px)';
                e.currentTarget.style.boxShadow = '0 4px 12px rgba(6, 182, 212, 0.45)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.transform = 'translateY(0)';
                e.currentTarget.style.boxShadow = '0 2px 8px rgba(6, 182, 212, 0.35)';
              }}
            >
              <Edit2 size={13} />
              <span>Edit Scope</span>
            </button>
          )}

          {/* Toggle Center Hexagon Metric */}
          <div style={{
            display: 'inline-flex',
            background: isDark ? '#1E293B' : '#F1F5F9',
            borderRadius: '10px',
            padding: '3px',
            border: `1px solid ${isDark ? '#334155' : '#CBD5E1'}`,
            fontSize: '12px',
            fontWeight: 700
          }}>
            <button
              type="button"
              onClick={() => setCenterDisplayMode('progress')}
              style={{
                background: centerDisplayMode === 'progress' ? (isDark ? '#334155' : '#FFFFFF') : 'transparent',
                color: centerDisplayMode === 'progress' ? (isDark ? '#FFFFFF' : '#0F172A') : (isDark ? '#94A3B8' : '#64748B'),
                border: 'none',
                borderRadius: '8px',
                padding: '5px 12px',
                cursor: 'pointer',
                boxShadow: centerDisplayMode === 'progress' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                transition: 'all 0.15s ease'
              }}
            >
              Progress %
            </button>
            <button
              type="button"
              onClick={() => setCenterDisplayMode('scope')}
              style={{
                background: centerDisplayMode === 'scope' ? (isDark ? '#334155' : '#FFFFFF') : 'transparent',
                color: centerDisplayMode === 'scope' ? (isDark ? '#FFFFFF' : '#0F172A') : (isDark ? '#94A3B8' : '#64748B'),
                border: 'none',
                borderRadius: '8px',
                padding: '5px 12px',
                cursor: 'pointer',
                boxShadow: centerDisplayMode === 'scope' ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                transition: 'all 0.15s ease'
              }}
            >
              Scope InchDia
            </button>
          </div>

          {/* Current Date Display */}
          <div style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            fontSize: '12.5px',
            fontWeight: 600,
            color: isDark ? '#94A3B8' : '#64748B',
            background: isDark ? '#1E293B' : '#F8FAFC',
            border: `1px solid ${isDark ? '#334155' : '#E2E8F0'}`,
            padding: '5px 12px',
            borderRadius: '9px',
            whiteSpace: 'nowrap'
          }}>
            <Calendar size={13} style={{ color: '#06B6D4', flexShrink: 0 }} />
            <span>DATE: <strong style={{ color: isDark ? '#FFFFFF' : '#0F172A', fontWeight: 700 }}>{getCurrentFormattedDate()}</strong></span>
          </div>
        </div>
      </div>

      {/* =========================================================================
          TWO-PANEL OVERALL ACTIVITY PROGRESS LAYOUT
          ---------------------------------------------------
          | LEFT (48%): Hexagon Chart | RIGHT (52%): Permanent Activity Details |
          ========================================================================= */}
      <div className="overall-activity-2part-grid">
        {/* =======================================================================
            LEFT COLUMN: HEXAGON ACTIVITY PROGRESS CHART (48% DESKTOP)
            ======================================================================= */}
        <div
          ref={svgContainerRef}
          className="hex-cluster-animated"
          style={{
            position: 'relative',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: isDark
              ? 'radial-gradient(ellipse at center, rgba(16, 185, 129, 0.08) 0%, rgba(15, 23, 42, 0.5) 70%, transparent 100%)'
              : 'radial-gradient(ellipse at center, rgba(6, 182, 212, 0.06) 0%, rgba(240, 249, 255, 0.6) 70%, transparent 100%)',
            border: `1px solid ${isDark ? '#334155' : '#BAE6FD'}`,
            borderRadius: '16px',
            padding: '16px',
            overflow: 'hidden',
            minHeight: '740px'
          }}
        >
          <svg
            viewBox={`0 0 ${SVG_WIDTH} ${SVG_HEIGHT}`}
            style={{
              width: '100%',
              maxWidth: '740px',
              height: 'auto',
              maxHeight: '840px',
              display: 'block',
              margin: 'auto'
            }}
          >
            <defs>
              {/* Ambient Background Radial Glow */}
              <radialGradient id="center-ambient-glow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor={isDark ? "rgba(16, 185, 129, 0.22)" : "rgba(6, 182, 212, 0.16)"} />
                <stop offset="65%" stopColor={isDark ? "rgba(59, 130, 246, 0.08)" : "rgba(37, 99, 235, 0.05)"} />
                <stop offset="100%" stopColor="transparent" />
              </radialGradient>

              {/* Specular White Gloss Gradient */}
              <linearGradient id="hex-specular-gloss" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.48" />
                <stop offset="40%" stopColor="#FFFFFF" stopOpacity="0.18" />
                <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.0" />
              </linearGradient>

              {/* Outer Drop Shadow Filter */}
              <filter id="hex-shadow-3d" x="-35%" y="-35%" width="170%" height="170%">
                <feDropShadow dx="0" dy="10" stdDeviation="12" floodColor="rgba(0, 0, 0, 0.38)" />
                <feDropShadow dx="0" dy="3" stdDeviation="4" floodColor="rgba(0, 0, 0, 0.22)" />
              </filter>

              {/* Hover Enhanced Glow Filter */}
              <filter id="hex-hover-glow" x="-45%" y="-45%" width="190%" height="190%">
                <feDropShadow dx="0" dy="14" stdDeviation="18" floodColor="rgba(0, 0, 0, 0.50)" />
                <feDropShadow dx="0" dy="0" stdDeviation="12" floodColor="rgba(255, 255, 255, 0.35)" />
              </filter>

              {/* Center Overall Hexagon Gradients */}
              <linearGradient id="grad-center" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor={CENTER_THEME.gradientStart} />
                <stop offset="50%" stopColor={CENTER_THEME.gradientMid} />
                <stop offset="100%" stopColor={CENTER_THEME.gradientEnd} />
              </linearGradient>

              <linearGradient id="bevel-center" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#A7F3D0" stopOpacity="0.8" />
                <stop offset="100%" stopColor="#047857" stopOpacity="0.6" />
              </linearGradient>

              {/* Gradients for each outer activity hexagon */}
              {outerHexCoords.map(hex => (
                <React.Fragment key={hex.key}>
                  <linearGradient id={`grad-${hex.key}`} x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor={hex.theme.gradientStart} />
                    <stop offset="50%" stopColor={hex.theme.gradientMid} />
                    <stop offset="100%" stopColor={hex.theme.gradientEnd} />
                  </linearGradient>
                  <linearGradient id={`bevel-${hex.key}`} x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor={hex.theme.strokeHighlight} stopOpacity="0.8" />
                    <stop offset="100%" stopColor={hex.theme.darkBase} stopOpacity="0.6" />
                  </linearGradient>
                </React.Fragment>
              ))}
            </defs>

            {/* Background Ambient Aura */}
            <circle cx={CX} cy={CY} r="380" fill="url(#center-ambient-glow)" />

            {/* =====================================================================
                1. TECH CIRCUIT CONNECTOR LINES (Center to Surrounding Hexagons)
                ===================================================================== */}
            <g className="connecting-lines" opacity="0.65">
              {outerHexCoords.map(hex => (
                <g key={`conn-${hex.key}`}>
                  <line
                    x1={CX}
                    y1={CY}
                    x2={hex.x}
                    y2={hex.y}
                    stroke={hex.theme.strokeHighlight}
                    strokeWidth="2.5"
                    strokeDasharray="4 6"
                    opacity="0.5"
                  />
                  <circle
                    cx={CX + (hex.x - CX) * 0.48}
                    cy={CY + (hex.y - CY) * 0.48}
                    r="4"
                    fill={hex.theme.strokeHighlight}
                    opacity="0.8"
                  />
                </g>
              ))}
            </g>

            {/* =====================================================================
                2. SURROUNDING 6 ACTIVITY HEXAGONS
                ===================================================================== */}
            {outerHexCoords.map(hex => {
              const isHovered = hoveredHexKey === hex.key;
              const isSelected = selectedKey === hex.key;
              const isActive = isHovered || isSelected;
              const ptsMain = getHexPoints(hex.x, hex.y, R_OUTER);
              const ptsBase3D = getHexPoints(hex.x, hex.y + 6, R_OUTER);
              const ptsInner = getHexPoints(hex.x, hex.y, R_OUTER - 4.5);
              const glossPath = getHexGlossPath(hex.x, hex.y, R_OUTER);

              return (
                <g
                  key={hex.key}
                  style={{
                    cursor: 'pointer',
                    transition: 'transform 0.25s cubic-bezier(0.34, 1.56, 0.64, 1)',
                    transformOrigin: `${hex.x}px ${hex.y}px`,
                    transform: isActive ? 'scale(1.04)' : 'scale(1)'
                  }}
                  onClick={() => {
                    setSelectedKey(prev => prev === hex.key ? null : hex.key);
                  }}
                  onMouseEnter={() => setHoveredHexKey(hex.key)}
                  onMouseLeave={() => setHoveredHexKey(null)}
                >
                  {/* 1. 3D Bottom Base Layer */}
                  <polygon
                    points={ptsBase3D}
                    fill={hex.theme.darkBase}
                    opacity="0.9"
                  />

                  {/* 2. Main Hexagon Polygon */}
                  <polygon
                    points={ptsMain}
                    fill={`url(#grad-${hex.key})`}
                    stroke={isActive ? '#FFFFFF' : `url(#bevel-${hex.key})`}
                    strokeWidth={isActive ? '3.5' : '2.5'}
                    filter={isActive ? 'url(#hex-hover-glow)' : 'url(#hex-shadow-3d)'}
                  />

                  {/* 3. Concentric Inner Chamfer Inset Bevel Line */}
                  <polygon
                    points={ptsInner}
                    fill="none"
                    stroke={isActive ? 'rgba(255, 255, 255, 0.65)' : 'rgba(255, 255, 255, 0.35)'}
                    strokeWidth="1.5"
                    pointerEvents="none"
                  />

                  {/* 4. Curved Specular Glass Gloss Reflection Overlay */}
                  <path
                    d={glossPath}
                    fill="url(#hex-specular-gloss)"
                    pointerEvents="none"
                  />

                  {/* Activity Name Pill at Top */}
                  <rect
                    x={hex.x - 70}
                    y={hex.y - 74}
                    width="140"
                    height="26"
                    rx="13"
                    fill={hex.theme.badgeBg}
                    stroke={hex.theme.badgeBorder}
                    strokeWidth="1.2"
                  />
                  <text
                    x={hex.x}
                    y={hex.y - 56}
                    textAnchor="middle"
                    fill="#FFFFFF"
                    fontSize="12"
                    fontWeight="800"
                    letterSpacing="0.8px"
                    style={{ textShadow: '0 1px 2px rgba(0,0,0,0.5)' }}
                  >
                    {hex.displayName || hex.name.toUpperCase()}
                  </text>

                  {/* Metric 1: InchDia Sum */}
                  <text
                    x={hex.x}
                    y={hex.y - 23}
                    textAnchor="middle"
                    fill="rgba(255, 255, 255, 0.88)"
                    fontSize="11.5"
                    fontWeight="700"
                    letterSpacing="0.5px"
                  >
                    INCHDIA
                  </text>
                  <text
                    x={hex.x}
                    y={hex.y + 7}
                    textAnchor="middle"
                    fill="#FFFFFF"
                    fontSize="20"
                    fontWeight="900"
                    style={{ textShadow: '0 2px 4px rgba(0,0,0,0.45)' }}
                  >
                    {hex.is_available ? formatIndianNumber(hex.inchdia) : '-'}
                  </text>

                  {/* Metric 2: Progress Percentage Pill at Bottom */}
                  <g transform={`translate(${hex.x - 58}, ${hex.y + 19})`}>
                    <rect
                      width="116"
                      height="26"
                      rx="13"
                      fill="rgba(0, 0, 0, 0.32)"
                      stroke="rgba(255, 255, 255, 0.25)"
                      strokeWidth="1"
                    />
                    <text
                      x="58"
                      y="18"
                      textAnchor="middle"
                      fill={hex.is_available && hex.tableInchProgress !== null ? '#FFFFFF' : 'rgba(255, 255, 255, 0.7)'}
                      fontSize="14"
                      fontWeight="800"
                    >
                      {hex.is_available && hex.tableInchProgress !== null ? formatPercentage(hex.tableInchProgress, { decimals: 1 }) : '-'}
                    </text>
                  </g>

                  {/* Metric 3: ISO Sheets Count in Footer */}
                  <text
                    x={hex.x}
                    y={hex.y + 70}
                    textAnchor="middle"
                    fill="rgba(255, 255, 255, 0.88)"
                    fontSize="12"
                    fontWeight="700"
                    letterSpacing="0.4px"
                  >
                    {hex.is_available && hex.iso_sheets !== null ? `${formatIndianNumber(hex.iso_sheets)} ISOs` : '-'}
                  </text>
                </g>
              );
            })}

            {/* =====================================================================
                3. CENTER OVERALL PROGRESS HEXAGON (LARGEST HEXAGON)
                ===================================================================== */}
            {(() => {
              const isHovered = hoveredHexKey === 'overall';
              const isSelected = selectedKey === 'overall';
              const isActive = isHovered || isSelected;
              const ptsMain = getHexPoints(CX, CY, R_CENTER);
              const ptsBase3D = getHexPoints(CX, CY + 8, R_CENTER);
              const ptsInner = getHexPoints(CX, CY, R_CENTER - 5.5);
              const glossPath = getHexGlossPath(CX, CY, R_CENTER);

              return (
                <g
                  style={{
                    cursor: 'pointer',
                    transition: 'transform 0.25s cubic-bezier(0.34, 1.56, 0.64, 1)',
                    transformOrigin: `${CX}px ${CY}px`,
                    transform: isActive ? 'scale(1.04)' : 'scale(1)'
                  }}
                  onClick={() => {
                    setSelectedKey(prev => prev === 'overall' ? null : 'overall');
                  }}
                  onMouseEnter={() => setHoveredHexKey('overall')}
                  onMouseLeave={() => setHoveredHexKey(null)}
                >
                  {/* 1. 3D Bottom Base Layer */}
                  <polygon
                    points={ptsBase3D}
                    fill={CENTER_THEME.darkBase}
                    opacity="0.95"
                  />

                  {/* 2. Main Center Hexagon Polygon */}
                  <polygon
                    points={ptsMain}
                    fill="url(#grad-center)"
                    stroke={isActive ? '#FFFFFF' : 'url(#bevel-center)'}
                    strokeWidth={isActive ? '4.5' : '3.5'}
                    filter={isActive ? 'url(#hex-hover-glow)' : 'url(#hex-shadow-3d)'}
                  />

                  {/* 3. Concentric Inner Chamfer Inset Bevel Line */}
                  <polygon
                    points={ptsInner}
                    fill="none"
                    stroke={isActive ? 'rgba(255, 255, 255, 0.75)' : 'rgba(255, 255, 255, 0.45)'}
                    strokeWidth="1.8"
                    pointerEvents="none"
                  />

                  {/* 4. Curved Specular Glass Gloss Reflection Overlay */}
                  <path
                    d={glossPath}
                    fill="url(#hex-specular-gloss)"
                    pointerEvents="none"
                  />

                  {/* Header Tag */}
                  <rect
                    x={CX - 96}
                    y={CY - 96}
                    width="192"
                    height="30"
                    rx="15"
                    fill={CENTER_THEME.badgeBg}
                    stroke={CENTER_THEME.badgeBorder}
                    strokeWidth="1.4"
                  />
                  <text
                    x={CX}
                    y={CY - 76}
                    textAnchor="middle"
                    fill="#FFFFFF"
                    fontSize="13.5"
                    fontWeight="900"
                    letterSpacing="1px"
                    style={{ textShadow: '0 1px 2px rgba(0,0,0,0.5)' }}
                  >
                    OVERALL PROGRESS
                  </text>

                  {/* Subtitle */}
                  <text
                    x={CX}
                    y={CY - 38}
                    textAnchor="middle"
                    fill="rgba(255, 255, 255, 0.9)"
                    fontSize="12"
                    fontWeight="700"
                    letterSpacing="0.5px"
                  >
                    {centerDisplayMode === 'scope' ? 'TOTAL SCOPE INCHDIA' : 'AVERAGE COMPLETION'}
                  </text>

                  {/* Primary Big Metric */}
                  <text
                    x={CX}
                    y={CY + 14}
                    textAnchor="middle"
                    fill="#FFFFFF"
                    fontSize={centerDisplayMode === 'scope' ? '36' : '46'}
                    fontWeight="900"
                    letterSpacing="-0.5px"
                    style={{ textShadow: '0 3px 6px rgba(0,0,0,0.45)' }}
                  >
                    {centerDisplayMode === 'scope'
                      ? formatIndianNumber(effectiveScopeInchDia)
                      : (avgOverallProgress !== null ? `${avgOverallProgress}%` : (hasScope ? '-' : 'N/A'))}
                  </text>

                  {/* Secondary Metric */}
                  <text
                    x={CX}
                    y={CY + 52}
                    textAnchor="middle"
                    fill="rgba(255, 255, 255, 0.95)"
                    fontSize="15"
                    fontWeight="800"
                  >
                    {centerDisplayMode === 'scope'
                      ? `Avg Completion: ${avgOverallProgress !== null ? `${avgOverallProgress}%` : '-'}`
                      : `Scope: ${formatIndianNumber(effectiveScopeInchDia)} ID`}
                  </text>

                  {/* ISO Total in Footer */}
                  <text
                    x={CX}
                    y={CY + 80}
                    textAnchor="middle"
                    fill="rgba(255, 255, 255, 0.85)"
                    fontSize="12.5"
                    fontWeight="700"
                  >
                    {formatIndianNumber(totalIsoSheetsCount)} Total ISOs
                  </text>
                </g>
              );
            })()}
          </svg>
        </div>

        {/* =======================================================================
            RIGHT COLUMN: PERMANENT ACTIVITY DETAILS (52% DESKTOP)
            ======================================================================= */}
        <div style={{
          display: 'flex',
          flexDirection: 'column',
          background: isDark ? '#1E293B' : '#FFFFFF',
          border: `1px solid ${isDark ? '#334155' : '#E2E8F0'}`,
          borderRadius: '16px',
          padding: '16px 20px',
          boxShadow: isDark
            ? '0 4px 20px rgba(0, 0, 0, 0.35)'
            : '0 2px 8px rgba(0, 0, 0, 0.04)',
          userSelect: 'none',
          minHeight: '740px'
        }}>
          {/* Details Panel Header */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingBottom: '12px',
            marginBottom: '12px',
            borderBottom: `1px solid ${isDark ? '#334155' : '#E2E8F0'}`
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div style={{
                width: '32px',
                height: '32px',
                borderRadius: '9px',
                background: 'rgba(16, 185, 129, 0.12)',
                color: '#10B981',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}>
                <BarChart2 size={18} />
              </div>
              <div>
                <h4 style={{ margin: 0, fontSize: '15px', fontWeight: 800, color: isDark ? '#FFFFFF' : '#0F172A' }}>
                  Permanent Activity Details
                </h4>
                
              </div>
            </div>

            <span style={{
              fontSize: '11.5px',
              fontWeight: 700,
              padding: '4px 10px',
              borderRadius: '8px',
              background: isDark ? '#0F172A' : '#F1F5F9',
              color: isDark ? '#94A3B8' : '#475569',
              border: `1px solid ${isDark ? '#334155' : '#CBD5E1'}`
            }}>
              7 Activities
            </span>
          </div>

          {/* List of 7 Activities in Compact 2-Column Responsive Grid */}
          <div
            className="permanent-activities-grid"
            style={{
              flex: 1,
              overflowY: 'auto',
              paddingRight: '2px',
              paddingBottom: '2px'
            }}
          >
            {detailsList.map((item, idx) => {
              const isHighlighted = (hoveredHexKey === item.key) || (selectedKey === item.key);
              const cardTheme = ACTIVITY_CARD_THEMES[item.key] || ACTIVITY_CARD_THEMES.overall;

              return (
                <div
                  key={item.key}
                  className="detail-card-animated"
                  onClick={() => setSelectedKey(prev => prev === item.key ? null : item.key)}
                  onMouseEnter={() => setHoveredHexKey(item.key)}
                  onMouseLeave={() => setHoveredHexKey(null)}
                  style={{
                    gridColumn: item.isOverall ? '1 / -1' : 'span 1',
                    padding: item.isOverall ? '12px 14px' : '10px 12px',
                    borderRadius: '12px',
                    transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                    border: isHighlighted
                      ? cardTheme.borderHover
                      : (isDark ? `1px solid ${cardTheme.borderDark}` : `1px solid ${cardTheme.borderLight}`),
                    background: isHighlighted
                      ? (isDark ? cardTheme.darkBaseBg : cardTheme.bg)
                      : (isDark ? cardTheme.darkBg : cardTheme.lightBg),
                    boxShadow: isHighlighted ? cardTheme.shadowHover : '0 1px 3px rgba(0, 0, 0, 0.04)',
                    transform: isHighlighted ? 'translateY(-2px)' : 'none',
                    animationDelay: `${idx * 0.03}s`,
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: '8px',
                    boxSizing: 'border-box',
                    minWidth: 0
                  }}
                >
                  {/* Row 1: Activity Name + Subtitle (LEFT) & Progress % Pill (RIGHT) */}
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '6px'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '7px', minWidth: 0, flex: 1 }}>
                      <span style={{
                        display: 'inline-block',
                        width: '8px',
                        height: '8px',
                        borderRadius: '50%',
                        background: cardTheme.color,
                        boxShadow: isHighlighted ? `0 0 8px ${cardTheme.color}` : `0 0 3px ${cardTheme.color}80`,
                        flexShrink: 0
                      }} />
                      <div style={{ minWidth: 0, overflow: 'hidden' }}>
                        <div style={{
                          fontSize: '13px',
                          fontWeight: 800,
                          color: isDark ? '#FFFFFF' : '#0F172A',
                          letterSpacing: '-0.2px',
                          lineHeight: 1.15,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis'
                        }}>
                          {item.name}
                        </div>
                        {item.fullName && item.fullName !== item.name && (
                          <div style={{
                            fontSize: '9.5px',
                            color: isDark ? '#94A3B8' : '#64748B',
                            fontWeight: 600,
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            marginTop: '1px'
                          }}>
                            {item.fullName}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Progress % Box / Pill */}
                    <div
                      style={{
                        fontSize: '11px',
                        fontWeight: 800,
                        padding: '2.5px 8px',
                        borderRadius: '6px',
                        background: cardTheme.color,
                        color: '#FFFFFF',
                        boxShadow: `0 1px 4px ${cardTheme.color}40`,
                        whiteSpace: 'nowrap',
                        flexShrink: 0,
                        letterSpacing: '0.2px'
                      }}
                    >
                      {item.is_available && item.progress !== null
                        ? formatPercentage(Number(item.progress), { decimals: 1 })
                        : '-'}
                    </div>
                  </div>

                  {/* Row 2: Mid Metric Boxes (InchDia on Left, ISO Sheets on Right - 50% / 50%) */}
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                    gap: '6px'
                  }}>
                    {/* InchDia Box */}
                    <div
                      style={{
                        background: isDark ? '#0F172A' : '#FFFFFF',
                        border: `1px solid ${isDark ? '#334155' : '#E2E8F0'}`,
                        borderRadius: '7px',
                        padding: '5px 8px',
                        minWidth: 0
                      }}
                    >
                      <span style={{
                        fontSize: '8.5px',
                        fontWeight: 700,
                        color: isDark ? '#94A3B8' : '#64748B',
                        textTransform: 'uppercase',
                        letterSpacing: '0.3px',
                        display: 'block',
                        lineHeight: 1.1
                      }}>
                        {item.isOverall ? 'Total Scope' : 'InchDia'}
                      </span>
                      <strong style={{
                        fontSize: '12.5px',
                        fontWeight: 800,
                        color: isDark ? '#FFFFFF' : '#0F172A',
                        display: 'block',
                        marginTop: '1.5px',
                        lineHeight: 1.1,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis'
                      }}>
                        {item.is_available ? formatIndianNumber(item.inchdia) : '-'}
                      </strong>
                    </div>

                    {/* ISO Sheets Box */}
                    <div
                      style={{
                        background: isDark ? '#0F172A' : '#FFFFFF',
                        border: `1px solid ${isDark ? '#334155' : '#E2E8F0'}`,
                        borderRadius: '7px',
                        padding: '5px 8px',
                        minWidth: 0
                      }}
                    >
                      <span style={{
                        fontSize: '8.5px',
                        fontWeight: 700,
                        color: isDark ? '#94A3B8' : '#64748B',
                        textTransform: 'uppercase',
                        letterSpacing: '0.3px',
                        display: 'block',
                        lineHeight: 1.1
                      }}>
                        {item.isOverall ? 'Total ISOs' : 'ISO Sheets'}
                      </span>
                      <strong style={{
                        fontSize: '12.5px',
                        fontWeight: 800,
                        color: isDark ? '#FFFFFF' : '#0F172A',
                        display: 'block',
                        marginTop: '1.5px',
                        lineHeight: 1.1,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis'
                      }}>
                        {item.is_available ? formatIndianNumber(item.iso_sheets) : '-'}
                      </strong>
                    </div>
                  </div>

                  {/* Row 3: Bottom Breakdown Boxes */}
                  {!item.isOverall ? (
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
                        gap: '5px'
                      }}
                    >
                      {/* Fresh Box */}
                      <div
                        style={{
                          background: isDark ? 'rgba(99, 102, 241, 0.12)' : '#EEF2FF',
                          border: `1px solid ${isDark ? 'rgba(99, 102, 241, 0.35)' : '#C7D2FE'}`,
                          borderRadius: '6px',
                          padding: '4px 3px',
                          textAlign: 'center',
                          minWidth: 0
                        }}
                      >
                        <span style={{
                          fontSize: '8px',
                          fontWeight: 700,
                          color: isDark ? '#A5B4FC' : '#4F46E5',
                          textTransform: 'uppercase',
                          letterSpacing: '0.2px',
                          display: 'block',
                          lineHeight: 1.1
                        }}>
                          Fresh
                        </span>
                        <strong style={{
                          fontSize: '11px',
                          fontWeight: 800,
                          color: isDark ? '#FFFFFF' : '#1E1B4B',
                          display: 'block',
                          marginTop: '1px',
                          lineHeight: 1.1,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis'
                        }}>
                          {formatIndianNumber(item.freshInch)}
                        </strong>
                      </div>

                      {/* Revision Box */}
                      <div
                        style={{
                          background: isDark ? 'rgba(249, 115, 22, 0.12)' : '#FFF7ED',
                          border: `1px solid ${isDark ? 'rgba(249, 115, 22, 0.35)' : '#FED7AA'}`,
                          borderRadius: '6px',
                          padding: '4px 3px',
                          textAlign: 'center',
                          minWidth: 0
                        }}
                      >
                        <span style={{
                          fontSize: '8px',
                          fontWeight: 700,
                          color: isDark ? '#FDBA74' : '#EA580C',
                          textTransform: 'uppercase',
                          letterSpacing: '0.2px',
                          display: 'block',
                          lineHeight: 1.1
                        }}>
                          Revision
                        </span>
                        <strong style={{
                          fontSize: '11px',
                          fontWeight: 800,
                          color: isDark ? '#FFFFFF' : '#7C2D12',
                          display: 'block',
                          marginTop: '1px',
                          lineHeight: 1.1,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis'
                        }}>
                          {formatIndianNumber(item.revInch)}
                        </strong>
                      </div>

                      {/* Void Box */}
                      <div
                        style={{
                          background: isDark ? 'rgba(37, 99, 235, 0.12)' : '#EFF6FF',
                          border: `1px solid ${isDark ? 'rgba(37, 99, 235, 0.35)' : '#BFDBFE'}`,
                          borderRadius: '6px',
                          padding: '4px 3px',
                          textAlign: 'center',
                          minWidth: 0
                        }}
                      >
                        <span style={{
                          fontSize: '8px',
                          fontWeight: 700,
                          color: isDark ? '#93C5FD' : '#1D4ED8',
                          textTransform: 'uppercase',
                          letterSpacing: '0.2px',
                          display: 'block',
                          lineHeight: 1.1
                        }}>
                          Void
                        </span>
                        <strong style={{
                          fontSize: '11px',
                          fontWeight: 800,
                          color: isDark ? '#FFFFFF' : '#1E3A8A',
                          display: 'block',
                          marginTop: '1px',
                          lineHeight: 1.1,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis'
                        }}>
                          {formatIndianNumber(item.voidInch)}
                        </strong>
                      </div>

                      {/* Deleted Box */}
                      <div
                        style={{
                          background: isDark ? 'rgba(239, 68, 68, 0.12)' : '#FEF2F2',
                          border: `1px solid ${isDark ? 'rgba(239, 68, 68, 0.35)' : '#FECACA'}`,
                          borderRadius: '6px',
                          padding: '4px 3px',
                          textAlign: 'center',
                          minWidth: 0
                        }}
                      >
                        <span style={{
                          fontSize: '8px',
                          fontWeight: 700,
                          color: isDark ? '#FCA5A5' : '#DC2626',
                          textTransform: 'uppercase',
                          letterSpacing: '0.2px',
                          display: 'block',
                          lineHeight: 1.1
                        }}>
                          Deleted
                        </span>
                        <strong style={{
                          fontSize: '11px',
                          fontWeight: 800,
                          color: isDark ? '#FFFFFF' : '#991B1B',
                          display: 'block',
                          marginTop: '1px',
                          lineHeight: 1.1,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis'
                        }}>
                          {item.delInch ? formatIndianNumber(item.delInch) : (item.is_available ? '0' : '-')}
                        </strong>
                      </div>
                    </div>
                  ) : (
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                        gap: '8px'
                      }}
                    >
                      {/* Project Scope Box */}
                      <div
                        style={{
                          background: isDark ? 'rgba(16, 185, 129, 0.12)' : '#ECFDF5',
                          border: `1px solid ${isDark ? 'rgba(16, 185, 129, 0.35)' : '#A7F3D0'}`,
                          borderRadius: '7px',
                          padding: '5px 8px',
                          textAlign: 'center',
                          minWidth: 0
                        }}
                      >
                        <span style={{
                          fontSize: '8.5px',
                          fontWeight: 700,
                          color: isDark ? '#6EE7B7' : '#059669',
                          textTransform: 'uppercase',
                          letterSpacing: '0.25px',
                          display: 'block',
                          lineHeight: 1.1
                        }}>
                          Project Scope
                        </span>
                        <strong style={{
                          fontSize: '12px',
                          fontWeight: 800,
                          color: isDark ? '#FFFFFF' : '#065F46',
                          display: 'block',
                          marginTop: '1.5px',
                          lineHeight: 1.1,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis'
                        }}>
                          {formatIndianNumber(effectiveScopeInchDia)} ID
                        </strong>
                      </div>

                      {/* Avg Completion Box */}
                      <div
                        style={{
                          background: isDark ? 'rgba(16, 185, 129, 0.12)' : '#ECFDF5',
                          border: `1px solid ${isDark ? 'rgba(16, 185, 129, 0.35)' : '#A7F3D0'}`,
                          borderRadius: '7px',
                          padding: '5px 8px',
                          textAlign: 'center',
                          minWidth: 0
                        }}
                      >
                        <span style={{
                          fontSize: '8.5px',
                          fontWeight: 700,
                          color: isDark ? '#6EE7B7' : '#059669',
                          textTransform: 'uppercase',
                          letterSpacing: '0.25px',
                          display: 'block',
                          lineHeight: 1.1
                        }}>
                          Avg Completion
                        </span>
                        <strong style={{
                          fontSize: '12px',
                          fontWeight: 800,
                          color: isDark ? '#FFFFFF' : '#065F46',
                          display: 'block',
                          marginTop: '1.5px',
                          lineHeight: 1.1,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis'
                        }}>
                          {avgOverallProgress !== null ? `${avgOverallProgress}%` : '-'}
                        </strong>
                      </div>

                      {/* Total ISOs Box */}
                      <div
                        style={{
                          background: isDark ? 'rgba(16, 185, 129, 0.12)' : '#ECFDF5',
                          border: `1px solid ${isDark ? 'rgba(16, 185, 129, 0.35)' : '#A7F3D0'}`,
                          borderRadius: '7px',
                          padding: '5px 8px',
                          textAlign: 'center',
                          minWidth: 0
                        }}
                      >
                        <span style={{
                          fontSize: '8.5px',
                          fontWeight: 700,
                          color: isDark ? '#6EE7B7' : '#059669',
                          textTransform: 'uppercase',
                          letterSpacing: '0.25px',
                          display: 'block',
                          lineHeight: 1.1
                        }}>
                          Total ISOs
                        </span>
                        <strong style={{
                          fontSize: '12px',
                          fontWeight: 800,
                          color: isDark ? '#FFFFFF' : '#065F46',
                          display: 'block',
                          marginTop: '1.5px',
                          lineHeight: 1.1,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis'
                        }}>
                          {formatIndianNumber(totalIsoSheetsCount)}
                        </strong>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* =========================================================================
          FOOTER STATUS / LEGEND PILLS
          ========================================================================= */}
      <div style={{
        marginTop: '16px',
        paddingTop: '16px',
        borderTop: `1px solid ${isDark ? '#1E293B' : '#E2E8F0'}`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexWrap: 'wrap',
        gap: '16px',
        fontSize: '12px'
      }}>
        {[
          { label: 'REL', color: '#2563EB' },
          { label: 'Field Markup', color: '#EA580C' },
          { label: 'Spoolgen', color: '#0891B2' },
          { label: 'Checking', color: '#7C3AED' },
          { label: 'eALPS', color: '#0284C7' },
          { label: 'Issued Status', color: '#DB2777' },
          { label: 'Overall Progress', color: '#059669' }
        ].map(item => (
          <div key={item.label} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ width: '10px', height: '10px', borderRadius: '3px', background: item.color, boxShadow: `0 0 6px ${item.color}60` }} />
            <span style={{ fontSize: '11.5px', fontWeight: 700, color: isDark ? '#94A3B8' : '#475569' }}>{item.label}</span>
          </div>
        ))}
      </div>

      {/* Edit Scope Modal */}
      <EditScopeModal
        isOpen={isScopeModalOpen}
        onClose={() => setIsScopeModalOpen(false)}
        projectName={projectName}
        displayAgScope={effectiveAgScope ?? (hasManualOverride ? manualAgScope : excelAgScope)}
        displayUgScope={effectiveUgScope ?? (hasManualOverride ? manualUgScope : excelUgScope)}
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
