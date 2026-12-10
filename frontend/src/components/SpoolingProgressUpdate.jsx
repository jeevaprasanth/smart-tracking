import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  TrendingUp, Search, RefreshCw, ExternalLink,
  CheckCircle2, Clock, X, Info, Check, Loader2,
  BarChart2, Layers
} from 'lucide-react';
import { formatIndianNumber, formatTableNumber } from './CpscDashboardTable.jsx';
import { formatPercentage } from '../utils/formatters.js';
import Toast from './Toast.jsx';
import { getApiBase } from '../config/api.js';

/**
 * Returns current date formatted dynamically as DD-MMM-YYYY in uppercase.
 * Example: 30-OCT-2026
 */
function getCurrentFormattedDate() {
  const d = new Date();
  const day = String(d.getDate()).padStart(2, '0');
  const monthNames = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  const month = monthNames[d.getMonth()];
  const year = d.getFullYear();
  return `${day}-${month}-${year}`;
}

/**
 * Safely format percentage string capped at 100.0% maximum.
 */
function formatPercentStr(val, isAvail = true) {
  if (!isAvail || val === null || val === undefined || val === '') return '-';
  const num = Number(val);
  if (isNaN(num)) return '-';
  const capped = Math.min(Math.max(num, 0), 100.0);
  return formatPercentage(capped, { decimals: 1 });
}

export default function SpoolingProgressUpdate({
  dashboards = [],
  onOpenDashboard,
  authToken,
  apiBase = getApiBase(),
  currentUser = null,
  theme = 'light',
  onRemarkSaved = null
}) {
  const [projectsData, setProjectsData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('progress_asc');
  const [asOnDate, setAsOnDate] = useState(() => getCurrentFormattedDate());
  const [fetchError, setFetchError] = useState(null);

  // Remarks state management (per Dashboard ID)
  const [remarksState, setRemarksState] = useState({});
  const [savingState, setSavingState] = useState({});
  const [savedState, setSavedState] = useState({});
  const [toast, setToast] = useState(null);

  const showToast = (message, type = 'success') => {
    setToast({ id: Date.now(), message, type });
  };

  const rawRole = (currentUser?.role || '').toUpperCase();
  const isUserManager = rawRole === 'USER_MANAGER' || rawRole === 'USER_MANAGEMENT_ADMIN';
  const isProjectAdmin = !isUserManager && (rawRole === 'PROJECT_ADMIN' || rawRole === 'ADMIN');

  const handleRemarkChange = (id, val) => {
    setRemarksState(prev => ({ ...prev, [id]: val }));
    if (savedState[id]) {
      setSavedState(prev => ({ ...prev, [id]: false }));
    }
  };

  const handleSaveRemark = async (dashboardId) => {
    const currentVal = remarksState[dashboardId] !== undefined ? remarksState[dashboardId] : '';
    const trimmedVal = currentVal.trim();

    setSavingState(prev => ({ ...prev, [dashboardId]: true }));

    try {
      const cleanBase = apiBase.endsWith('/api') ? apiBase : `${apiBase.replace(/\/+$/, '')}/api`;
      const res = await fetch(`${cleanBase}/dashboards/${dashboardId}/remarks`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { 'Authorization': `Bearer ${authToken}` } : {})
        },
        body: JSON.stringify({ remarks: trimmedVal })
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.detail || `Server returned HTTP ${res.status}`);
      }

      const data = await res.json();
      const savedRemarks = data.remarks !== undefined ? data.remarks : trimmedVal;

      setProjectsData(prevList => prevList.map(item => {
        if (item.id === dashboardId || item.dashboard_id === dashboardId) {
          return {
            ...item,
            remarks: savedRemarks && savedRemarks.trim() ? savedRemarks.trim() : '-'
          };
        }
        return item;
      }));

      setRemarksState(prev => ({ ...prev, [dashboardId]: savedRemarks }));
      setSavingState(prev => ({ ...prev, [dashboardId]: false }));
      setSavedState(prev => ({ ...prev, [dashboardId]: true }));

      showToast('Remark saved successfully.', 'success');

      if (onRemarkSaved) {
        onRemarkSaved();
      }

      setTimeout(() => {
        setSavedState(prev => ({ ...prev, [dashboardId]: false }));
      }, 2500);

    } catch (err) {
      console.error('Failed to save remark:', err);
      setSavingState(prev => ({ ...prev, [dashboardId]: false }));
      showToast('Unable to save remark. Please try again.', 'error');
    }
  };

  const isDark = theme === 'dark';

  // Fetch authoritative consolidated multi-project progress data from backend
  const fetchProgressData = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setFetchError(null);

    try {
      const cleanBase = apiBase.endsWith('/api') ? apiBase : `${apiBase.replace(/\/+$/, '')}/api`;
      const res = await fetch(`${cleanBase}/dashboards/spooling-progress-update`, {
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { 'Authorization': `Bearer ${authToken}` } : {})
        }
      });

      if (!res.ok) {
        throw new Error(`Server returned HTTP ${res.status}`);
      }

      const json = await res.json();
      if (json.status === 'success' && Array.isArray(json.projects)) {
        setProjectsData(json.projects);
        if (json.as_on_date) {
          setAsOnDate(json.as_on_date);
        } else {
          setAsOnDate(getCurrentFormattedDate());
        }
      } else {
        throw new Error('Invalid response structure from server');
      }
    } catch (err) {
      console.warn('Could not fetch consolidated progress from backend, using dashboard metadata fallback:', err);
      setFetchError(err.message);

      // Graceful fallback from dashboards prop
      if (dashboards && dashboards.length > 0) {
        const fallbackList = dashboards.map((d, index) => {
          const effScope = d.effective_total_scope !== undefined && d.effective_total_scope !== null
            ? Number(d.effective_total_scope)
            : (d.manual_total_scope !== undefined && d.manual_total_scope !== null ? Number(d.manual_total_scope) : null);

          return {
            id: d.id,
            dashboard_id: d.id,
            project_name: d.project_name || d.name || `Project ${index + 1}`,
            dashboard_name: d.name || d.project_name,
            created_by: d.created_by || d.created_by_admin_name || d.username || '—',
            created_by_admin_name: d.created_by_admin_name || d.created_by || d.username || '—',
            updated_at: d.updated_at,
            created_at: d.created_at,
            last_refreshed_at: d.last_refreshed_at || d.updated_at,
            remarks: d.remarks && String(d.remarks).trim() ? String(d.remarks).trim() : '-',
            overall_scope: effScope,
            effective_total_scope: effScope,
            overall_progress: d.overall_progress !== undefined ? Number(d.overall_progress) : null,
            status: d.overall_progress >= 100 ? 'completed' : (d.overall_progress > 0 ? 'in_progress' : 'ready'),
            activities: {
              rel: { name: 'Engineering Received', iso_sheets: null, inchdia: null, progress_pct: null, is_available: true },
              fmr: { name: 'Field Markup Received', iso_sheets: null, inchdia: null, progress_pct: null, is_available: true },
              spoolgen: { name: 'Spooling Completed', iso_sheets: null, inchdia: null, progress_pct: null, is_available: true },
              checking: { name: 'Checking Completed', iso_sheets: null, inchdia: null, progress_pct: null, is_available: true },
              ealps: { name: 'eALPS Completed', iso_sheets: null, inchdia: null, progress_pct: null, is_available: true },
              issued: { name: 'Issued Status', iso_sheets: null, inchdia: d.total_inchdia, progress_pct: d.overall_progress, is_available: true }
            }
          };
        });
        setProjectsData(fallbackList);
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [apiBase, authToken, dashboards]);

  useEffect(() => {
    fetchProgressData();
  }, [fetchProgressData]);

  // Single-source helper to extract/calculate project's authoritative overall progress percentage
  const getProjectProgress = (item) => {
    if (item.overall_progress !== null && item.overall_progress !== undefined) {
      const val = Number(item.overall_progress);
      if (!isNaN(val)) return Math.min(Math.max(val, 0), 100);
    }
    const scopeVal = item.overall_scope !== null && item.overall_scope !== undefined
      ? Number(item.overall_scope)
      : (item.effective_total_scope !== null && item.effective_total_scope !== undefined ? Number(item.effective_total_scope) : 0);
    const scope = isNaN(scopeVal) ? 0 : Math.max(scopeVal, 0);
    const spoolVal = Number(item.activities?.spoolgen?.inchdia);
    const spoolgenInchDia = isNaN(spoolVal) ? 0 : Math.max(spoolVal, 0);
    if (scope > 0) {
      return Math.min(Math.max((spoolgenInchDia / scope) * 100, 0), 100);
    }
    return 0;
  };

  // Filter & Sort
  const filteredAndSortedProjects = useMemo(() => {
    let result = [...projectsData];

    // Search query filter: Project Name, Dashboard Name, Created By
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      result = result.filter(item => {
        const pName = (item.project_name || '').toLowerCase();
        const dName = (item.dashboard_name || '').toLowerCase();
        const creator = (item.created_by || item.created_by_admin_name || '').toLowerCase();
        return pName.includes(q) || dName.includes(q) || creator.includes(q);
      });
    }

    // Sort
    result.sort((a, b) => {
      switch (sortBy) {
        case 'progress_asc': {
          const progA = getProjectProgress(a);
          const progB = getProjectProgress(b);
          if (progA !== progB) {
            return progA - progB;
          }
          return (a.project_name || '').localeCompare(b.project_name || '', undefined, { sensitivity: 'base' });
        }
        case 'progress_desc': {
          const progA = getProjectProgress(a);
          const progB = getProjectProgress(b);
          if (progA !== progB) {
            return progB - progA;
          }
          return (a.project_name || '').localeCompare(b.project_name || '', undefined, { sensitivity: 'base' });
        }
        case 'name_asc':
          return (a.project_name || '').localeCompare(b.project_name || '', undefined, { sensitivity: 'base' });
        case 'name_desc':
          return (b.project_name || '').localeCompare(a.project_name || '', undefined, { sensitivity: 'base' });
        case 'updated_desc': {
          const tA = new Date(a.last_refreshed_at || a.updated_at || a.created_at || 0).getTime();
          const tB = new Date(b.last_refreshed_at || b.updated_at || b.created_at || 0).getTime();
          if (tA !== tB) return tB - tA;
          return (a.project_name || '').localeCompare(b.project_name || '', undefined, { sensitivity: 'base' });
        }
        case 'created_desc': {
          const tA = new Date(a.created_at || 0).getTime();
          const tB = new Date(b.created_at || 0).getTime();
          if (tA !== tB) return tB - tA;
          return (a.project_name || '').localeCompare(b.project_name || '', undefined, { sensitivity: 'base' });
        }
        default: {
          const progA = getProjectProgress(a);
          const progB = getProjectProgress(b);
          if (progA !== progB) {
            return progA - progB;
          }
          return (a.project_name || '').localeCompare(b.project_name || '', undefined, { sensitivity: 'base' });
        }
      }
    });

    return result;
  }, [projectsData, searchQuery, sortBy]);

  // Chart Progress Line Overlay Mode: 'percent' (Progress % w.r.t Scope) or 'cumulative' (Cumulative Inch Dia)
  const [chartLineMode, setChartLineMode] = useState('percent');
  const [hiddenChartSeries, setHiddenChartSeries] = useState({});
  const [hoveredProjectRow, setHoveredProjectRow] = useState(null);

  const toggleChartSeries = (seriesKey) => {
    setHiddenChartSeries((prev) => ({ ...prev, [seriesKey]: !prev[seriesKey] }));
  };

  const COMPARISON_SERIES = useMemo(() => [
    { key: 'scope', label: 'Overall Scope (Inch Dia)', shortLabel: 'Overall Scope', color: '#3B82F6' },
    { key: 'engineeringReceived', label: 'Engineering Received (Inch Dia)', shortLabel: 'Engineering Received', color: '#06B6D4' },
    { key: 'fieldMarkupReceived', label: 'Field Markup Received (Inch Dia)', shortLabel: 'Field Markup Received', color: '#F59E0B' },
    { key: 'spoolingCompleted', label: 'Spooling Completed (Inch Dia)', shortLabel: 'Spooling Completed', color: '#10B981' },
    { key: 'ealpsCompleted', label: 'eALPS Completed (Inch Dia)', shortLabel: 'eALPS Completed', color: '#8B5CF6' }
  ], []);

  // Helper to format Inch Dia values for tooltip while handling missing/null consistently with table
  const formatTooltipId = (val) => {
    if (val === null || val === undefined || val === '') return '-';
    const strVal = String(val).trim().toLowerCase();
    if (['none', 'null', 'undefined', 'nan', '-', '--', 'n/a'].includes(strVal)) return '-';
    const num = Number(val);
    if (isNaN(num)) return '-';
    return `${formatIndianNumber(num)} ID`;
  };

  // Helper to format Progress % for tooltip
  const formatTooltipProgress = (pct) => {
    if (pct === null || pct === undefined || isNaN(Number(pct))) return '0%';
    const num = Number(pct);
    return `${num % 1 === 0 ? num : num.toFixed(1)}%`;
  };

  // Multi-Series Project-wise Progress Chart Data (Computed strictly from table records)
  const chartData = useMemo(() => {
    return filteredAndSortedProjects.map((row, idx) => {
      const acts = row.activities || {};

      // 1. Overall Scope: strictly uses the exact table scope value
      const rawScope = (row.overall_scope !== null && row.overall_scope !== undefined)
        ? row.overall_scope
        : row.effective_total_scope;
      const numScope = (rawScope !== null && rawScope !== undefined && !isNaN(Number(rawScope)))
        ? Math.max(Number(rawScope), 0)
        : 0;

      // 2. Engineering Received: strictly uses table acts.rel.inchdia
      const rawRel = acts.rel?.inchdia;
      const numRel = (rawRel !== null && rawRel !== undefined && !isNaN(Number(rawRel)))
        ? Math.max(Number(rawRel), 0)
        : 0;

      // 3. Field Markup Received: strictly uses table acts.fmr.inchdia
      const rawFmr = acts.fmr?.inchdia;
      const numFmr = (rawFmr !== null && rawFmr !== undefined && !isNaN(Number(rawFmr)))
        ? Math.max(Number(rawFmr), 0)
        : 0;

      // 4. Spooling Completed: strictly uses table acts.spoolgen.inchdia
      const rawSpool = acts.spoolgen?.inchdia;
      const numSpool = (rawSpool !== null && rawSpool !== undefined && !isNaN(Number(rawSpool)))
        ? Math.max(Number(rawSpool), 0)
        : 0;

      // 5. eALPS Completed: strictly uses table acts.ealps.inchdia
      const rawEalps = acts.ealps?.inchdia;
      const numEalps = (rawEalps !== null && rawEalps !== undefined && !isNaN(Number(rawEalps)))
        ? Math.max(Number(rawEalps), 0)
        : 0;

      // 6. Overall Project Progress %: strictly uses the table's authoritative progress helper
      const rawProgress = getProjectProgress(row);
      const progressPct = Math.min(Math.max(Math.round(Number(rawProgress) * 10) / 10, 0), 100);
      const hasScope = numScope > 0;
      const ealpsScopePct = hasScope
        ? Math.min(Math.max(Math.round(((numEalps / numScope) * 100) * 10) / 10, 0), 100)
        : null;

      // Cumulative Inch Dia for each project independently (avoid cross-project accumulation / double counting)
      const projectCumulativeInchDia = numSpool;

      return {
        id: row.id || `proj_${idx}`,
        projectName: row.project_name || row.dashboard_name || `Project ${idx + 1}`,
        // Numeric values for comparison bars & progress panel
        scope: numScope,
        engineeringReceived: numRel,
        fieldMarkupReceived: numFmr,
        spoolingCompleted: numSpool,
        ealpsCompleted: numEalps,
        hasScope,
        ealpsScopePct,
        progressPct,
        cumulativeInchDia: projectCumulativeInchDia,
        // Raw values directly from table record for missing-value safety and exact tooltip formatting
        rawScope,
        rawEngineeringReceived: rawRel,
        rawFieldMarkupReceived: rawFmr,
        rawSpoolingCompleted: rawSpool,
        rawEalpsCompleted: rawEalps,
        raw: row
      };
    });
  }, [filteredAndSortedProjects]);

  const comparisonAxis = useMemo(() => {
    const visibleKeys = COMPARISON_SERIES.filter((s) => !hiddenChartSeries[s.key]).map((s) => s.key);
    let maxVal = 0;
    chartData.forEach((item) => {
      visibleKeys.forEach((k) => {
        const v = Number(item[k] || 0);
        if (v > maxVal) maxVal = v;
      });
    });
    if (maxVal <= 0) {
      return { axisMax: 100, ticks: [0, 25, 50, 75, 100] };
    }
    const rawStep = maxVal / 4;
    const pow10 = Math.pow(10, Math.floor(Math.log10(rawStep)));
    const unit = pow10 >= 100000 ? 50000 : Math.max(pow10 / 2, 1);
    const step = Math.ceil(rawStep / unit) * unit;
    return {
      axisMax: step * 4,
      ticks: [0, step, step * 2, step * 3, step * 4]
    };
  }, [chartData, COMPARISON_SERIES, hiddenChartSeries]);

  const maxCumulativeId = useMemo(() => {
    return Math.max(...chartData.map((d) => Number(d.cumulativeInchDia || 0)), 0);
  }, [chartData]);

  // Handle clicking Project name to open that exact saved dashboard
  const handleProjectClick = (projRecord) => {
    if (!onOpenDashboard) return;
    const targetDashboard = dashboards.find(d => d.id === projRecord.id) || {
      id: projRecord.id,
      project_name: projRecord.project_name,
      name: projRecord.dashboard_name
    };
    onOpenDashboard(targetDashboard);
  };

  // Row base background based on theme & status
  const getRowBackground = (item) => {
    const isCompleted = item.status === 'completed' || (item.overall_progress !== null && Number(item.overall_progress) >= 100);
    const isMissing = item.status === 'missing_source';

    if (isMissing) {
      return isDark ? 'rgba(239, 68, 68, 0.10)' : '#FEF2F2';
    }
    if (isCompleted) {
      return isDark ? '#0D2E24' : '#EAF8EF';
    }
    return isDark ? '#0B192C' : '#FFFFFF';
  };

  // Color scheme constants following Master Reference (Dark Teal / Navy headers)
  const headerBgPrimary = isDark ? '#061828' : '#0D2B45';
  const headerBgSecondary = isDark ? '#0A2238' : '#143857';
  const cellBorder = isDark ? '1px solid rgba(255, 255, 255, 0.10)' : '1px solid #CBD5E1';
  const groupDividerBorder = isDark ? '2px solid rgba(56, 189, 248, 0.45)' : '2px solid #0288D1';
  const stickyBoundaryShadow = isDark
    ? '4px 0 10px rgba(0, 0, 0, 0.55)'
    : '4px 0 10px rgba(0, 0, 0, 0.12)';

  // 4 Activity Groups definitions (Checking and Issued completely removed)
  const ACTIVITY_GROUPS = [
    { key: 'rel', title: 'ENGINEERING RECEIVED' },
    { key: 'fmr', title: 'FIELD MARKUP RECEIVED' },
    { key: 'spoolgen', title: 'SPOOLING COMPLETED' },
    { key: 'ealps', title: 'eALPS COMPLETED' }
  ];

  return (
    <div style={{
      padding: '16px 20px 36px',
      width: '100%',
      maxWidth: '100%',
      margin: '0 auto',
      boxSizing: 'border-box'
    }}>
      {/* 1. Page Header: Title & Dynamic Date */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '14px',
        marginBottom: '16px'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{
            width: '42px',
            height: '42px',
            borderRadius: '10px',
            background: 'linear-gradient(135deg, #0288D1 0%, #00BCD4 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#FFFFFF',
            boxShadow: '0 4px 12px rgba(2, 136, 209, 0.35)',
            flexShrink: 0
          }}>
            <TrendingUp size={22} />
          </div>
          <div>
            <h1 style={{
              margin: 0,
              fontSize: '22px',
              fontWeight: 800,
              color: isDark ? '#F1F5F9' : '#0F172A',
              letterSpacing: '-0.3px',
              lineHeight: 1.2
            }}>
              Spooling Progress Update
            </h1>
            <p style={{
              margin: '3px 0 0',
              fontSize: '12.5px',
              color: isDark ? '#94A3B8' : '#64748B',
              fontWeight: 500
            }}>
              {/* Consolidated Multi-Project Scope & Progress Overview */}
            </p>
          </div>
        </div>

        {/* Top-Right: Dynamic As On Date Badge & Refresh Button */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            background: isDark ? 'rgba(56, 189, 248, 0.12)' : 'rgba(2, 136, 209, 0.08)',
            border: isDark ? '1px solid rgba(56, 189, 248, 0.32)' : '1px solid rgba(2, 136, 209, 0.25)',
            padding: '7px 14px',
            borderRadius: '8px',
            fontSize: '13px',
            fontWeight: 700,
            color: isDark ? '#38BDF8' : '#0288D1',
            letterSpacing: '0.3px',
            boxShadow: '0 1px 4px rgba(0,0,0,0.04)'
          }}>
            <Clock size={15} style={{ color: isDark ? '#38BDF8' : '#0288D1' }} />
            <span>As on {asOnDate}</span>
          </div>

          <button
            type="button"
            onClick={() => fetchProgressData(true)}
            disabled={refreshing || loading}
            title="Refresh All Project Analytics"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              background: isDark ? '#1E293B' : '#FFFFFF',
              border: isDark ? '1px solid #334155' : '1px solid #CBD5E1',
              color: isDark ? '#E2E8F0' : '#334155',
              padding: '7px 14px',
              borderRadius: '8px',
              fontSize: '12.5px',
              fontWeight: 600,
              cursor: (refreshing || loading) ? 'not-allowed' : 'pointer',
              opacity: (refreshing || loading) ? 0.6 : 1,
              transition: 'all 0.15s ease',
              boxShadow: '0 1px 4px rgba(0,0,0,0.04)'
            }}
          >
            <RefreshCw size={14} className={refreshing ? 'spin' : ''} />
            <span>{refreshing ? 'Refreshing...' : 'Refresh'}</span>
          </button>
        </div>
      </div>


      {/* 2. Controls Toolbar: Search, Sort, Project Count */}
      <div style={{
        background: isDark ? '#0F172A' : '#FFFFFF',
        border: isDark ? '1px solid #1E293B' : '1px solid #CBD5E1',
        borderRadius: '8px',
        padding: '10px 16px',
        marginBottom: '14px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '12px',
        boxShadow: isDark ? '0 2px 8px rgba(0,0,0,0.25)' : '0 1px 4px rgba(0,0,0,0.03)'
      }}>
        {/* Left: Search Box */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          background: isDark ? '#1E293B' : '#F8FAFC',
          border: isDark ? '1px solid #334155' : '1px solid #CBD5E1',
          borderRadius: '7px',
          padding: '6px 12px',
          width: '300px',
          maxWidth: '100%',
          position: 'relative'
        }}>
          <Search size={15} style={{ color: isDark ? '#94A3B8' : '#64748B', flexShrink: 0 }} />
          <input
            type="text"
            placeholder="Search Project..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{
              border: 'none',
              background: 'transparent',
              outline: 'none',
              fontSize: '13px',
              color: isDark ? '#F1F5F9' : '#0F172A',
              width: '100%'
            }}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              style={{
                border: 'none',
                background: 'transparent',
                cursor: 'pointer',
                color: isDark ? '#94A3B8' : '#64748B',
                padding: '2px',
                display: 'flex',
                alignItems: 'center'
              }}
              title="Clear Search"
            >
              <X size={13} />
            </button>
          )}
        </div>

        {/* Right: Sort & Project Counter */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{
              fontSize: '12px',
              fontWeight: 700,
              color: isDark ? '#94A3B8' : '#64748B'
            }}>
              Sort By:
            </span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              style={{
                background: isDark ? '#1E293B' : '#F8FAFC',
                border: isDark ? '1px solid #334155' : '1px solid #CBD5E1',
                borderRadius: '7px',
                padding: '6px 12px',
                fontSize: '12.5px',
                fontWeight: 600,
                color: isDark ? '#E2E8F0' : '#334155',
                outline: 'none',
                cursor: 'pointer'
              }}
            >
              <option value="progress_asc">Progress (Lowest First)</option>
              <option value="name_asc">Project Name (A - Z)</option>
              <option value="name_desc">Project Name (Z - A)</option>
              <option value="updated_desc">Latest Updated</option>
              <option value="created_desc">Created Date</option>
              <option value="progress_desc">Progress (Highest First)</option>
              
            </select>
          </div>

          <div style={{
            background: isDark ? 'rgba(56, 189, 248, 0.15)' : 'rgba(2, 136, 209, 0.09)',
            border: isDark ? '1px solid rgba(56, 189, 248, 0.3)' : '1px solid rgba(2, 136, 209, 0.25)',
            padding: '5px 12px',
            borderRadius: '6px',
            fontSize: '12px',
            fontWeight: 800,
            color: isDark ? '#38BDF8' : '#0288D1',
            letterSpacing: '0.3px'
          }}>
            {filteredAndSortedProjects.length} Projects
          </div>
        </div>
      </div>


      {/* 3. Consolidated Multi-Project Table Container (100% Screen Fit, No Horizontal Scrolling) */}
      <div style={{
        background: isDark ? '#0F172A' : '#FFFFFF',
        border: isDark ? '1px solid #1E293B' : '1px solid #CBD5E1',
        borderRadius: '8px',
        overflow: 'hidden',
        boxShadow: isDark ? '0 4px 16px rgba(0, 0, 0, 0.4)' : '0 2px 10px rgba(0, 0, 0, 0.05)',
        width: '100%',
        maxWidth: '100%'
      }}>
        <div style={{
          overflowX: 'hidden',
          overflowY: 'auto',
          maxHeight: 'calc(100vh - 215px)',
          position: 'relative',
          width: '100%'
        }}>
          <table style={{
            borderCollapse: 'separate',
            borderSpacing: 0,
            width: '100%',
            maxWidth: '100%',
            tableLayout: 'fixed',
            textAlign: 'center',
            backgroundColor: isDark ? '#0F172A' : '#FFFFFF'
          }}>
            {/* Column Width Allocations (Total 100% Proportional Fit) */}
            <colgroup>
              {[
                '4.5%', '11.5%', '9%',
                '5.3%', '5.3%', '5.4%',
                '5.3%', '5.3%', '5.4%',
                '5.3%', '5.3%', '5.4%',
                '5.3%', '5.3%', '5.4%',
                '11%'
              ].map((w, i) => (
                <col key={i} style={{ width: w }} />
              ))}
            </colgroup>

            {/* Table Headers */}
            <thead>
              {/* Header Row 1: Primary Grouped Headers (Height: 42px, Sticky Top 0) */}
              <tr style={{
                background: headerBgPrimary,
                color: '#FFFFFF'
              }}>
                {/* 1. S.No */}
                <th
                  rowSpan={2}
                  style={{
                    position: 'sticky',
                    top: 0,
                    zIndex: 10,
                    background: headerBgPrimary,
                    color: '#FFFFFF',
                    padding: '8px 4px',
                    fontWeight: 800,
                    fontSize: '12px',
                    height: '82px',
                    boxSizing: 'border-box',
                    verticalAlign: 'middle',
                    textAlign: 'center',
                    borderRight: cellBorder,
                    borderBottom: cellBorder
                  }}
                >
                  S.No
                </th>

                {/* 2. Project */}
                <th
                  rowSpan={2}
                  style={{
                    position: 'sticky',
                    top: 0,
                    zIndex: 10,
                    background: headerBgPrimary,
                    color: '#FFFFFF',
                    padding: '8px 8px',
                    fontWeight: 800,
                    fontSize: '12.5px',
                    textAlign: 'left',
                    verticalAlign: 'middle',
                    height: '82px',
                    boxSizing: 'border-box',
                    borderRight: cellBorder,
                    borderBottom: cellBorder
                  }}
                >
                  Project
                </th>

                {/* 3. Overall Scope */}
                <th
                  rowSpan={2}
                  style={{
                    position: 'sticky',
                    top: 0,
                    zIndex: 10,
                    background: headerBgPrimary,
                    color: '#FFFFFF',
                    padding: '8px 6px',
                    fontWeight: 800,
                    fontSize: '12px',
                    textAlign: 'right',
                    verticalAlign: 'middle',
                    height: '82px',
                    boxSizing: 'border-box',
                    borderRight: groupDividerBorder,
                    borderBottom: cellBorder
                  }}
                >
                  Overall Scope
                </th>

                {/* 4 Activities: Engineering Received, Field Markup Received, Spooling Completed, eALPS Completed */}
                {ACTIVITY_GROUPS.map((actGrp, grpIdx) => (
                  <th
                    key={`act_group_${actGrp.key}`}
                    colSpan={3}
                    style={{
                      position: 'sticky',
                      top: 0,
                      zIndex: 9,
                      background: headerBgPrimary,
                      color: '#FFFFFF',
                      padding: '10px 4px',
                      fontWeight: 800,
                      fontSize: '11.5px',
                      letterSpacing: '0.3px',
                      height: '42px',
                      boxSizing: 'border-box',
                      borderRight: grpIdx === 3 ? groupDividerBorder : cellBorder,
                      borderBottom: cellBorder,
                      textTransform: 'uppercase',
                      textAlign: 'center'
                    }}
                  >
                    {actGrp.title}
                  </th>
                ))}

                {/* 8. Remarks */}
                <th
                  rowSpan={2}
                  style={{
                    position: 'sticky',
                    top: 0,
                    zIndex: 10,
                    background: headerBgPrimary,
                    color: '#FFFFFF',
                    padding: '8px 8px',
                    fontWeight: 800,
                    fontSize: '12px',
                    verticalAlign: 'middle',
                    textAlign: 'left',
                    height: '82px',
                    boxSizing: 'border-box',
                    borderRight: cellBorder,
                    borderBottom: cellBorder
                  }}
                >
                  Remarks
                </th>
              </tr>

              {/* Header Row 2: Sub-headers for the 4 activities (Height: 40px, Sticky Top 42px) */}
              <tr style={{
                background: headerBgSecondary,
                color: '#E0F2FE'
              }}>
                {ACTIVITY_GROUPS.map((actGrp, grpIdx) => (
                  <React.Fragment key={`subhead_group_${actGrp.key}`}>
                    {/* Subhead 1: No. of ISO Sheets */}
                    <th style={{
                      position: 'sticky',
                      top: '42px',
                      zIndex: 10,
                      background: headerBgSecondary,
                      color: '#E0F2FE',
                      padding: '5px 2px',
                      fontWeight: 700,
                      fontSize: '10px',
                      lineHeight: 1.2,
                      height: '40px',
                      boxSizing: 'border-box',
                      borderRight: cellBorder,
                      borderBottom: cellBorder,
                      textAlign: 'center'
                    }}>
                      <span style={{ display: 'block' }}>No. of ISO</span>
                      <span style={{ display: 'block' }}>Sheets</span>
                    </th>

                    {/* Subhead 2: Inch Dia */}
                    <th style={{
                      position: 'sticky',
                      top: '42px',
                      zIndex: 10,
                      background: headerBgSecondary,
                      color: '#E0F2FE',
                      padding: '5px 2px',
                      fontWeight: 700,
                      fontSize: '10.5px',
                      lineHeight: 1.2,
                      height: '40px',
                      boxSizing: 'border-box',
                      borderRight: cellBorder,
                      borderBottom: cellBorder,
                      textAlign: 'center'
                    }}>
                      <span style={{ display: 'block' }}>Inch</span>
                      <span style={{ display: 'block' }}>Dia</span>
                    </th>

                    {/* Subhead 3: % w.r.t Scope */}
                    <th style={{
                      position: 'sticky',
                      top: '42px',
                      zIndex: 10,
                      background: headerBgSecondary,
                      color: '#E0F2FE',
                      padding: '5px 2px',
                      fontWeight: 700,
                      fontSize: '10px',
                      lineHeight: 1.2,
                      height: '40px',
                      boxSizing: 'border-box',
                      borderRight: grpIdx === 3 ? groupDividerBorder : cellBorder,
                      borderBottom: cellBorder,
                      textAlign: 'center'
                    }}>
                      <span style={{ display: 'block' }}>% w.r.t</span>
                      <span style={{ display: 'block' }}>Scope</span>
                    </th>
                  </React.Fragment>
                ))}
              </tr>
            </thead>

            {/* Table Body */}
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={16} style={{
                    padding: '48px 20px',
                    textAlign: 'center',
                    color: isDark ? '#94A3B8' : '#64748B',
                    backgroundColor: isDark ? '#0B192C' : '#FFFFFF'
                  }}>
                    <RefreshCw size={24} className="spin" style={{ margin: '0 auto 10px', display: 'block', color: '#0288D1' }} />
                    <span style={{ fontSize: '13.5px', fontWeight: 700 }}>Loading consolidated project progress report...</span>
                  </td>
                </tr>
              ) : filteredAndSortedProjects.length === 0 ? (
                <tr>
                  <td colSpan={16} style={{
                    padding: '48px 20px',
                    textAlign: 'center',
                    color: isDark ? '#94A3B8' : '#64748B',
                    backgroundColor: isDark ? '#0B192C' : '#FFFFFF'
                  }}>
                    <Info size={24} style={{ margin: '0 auto 10px', display: 'block', color: '#94A3B8' }} />
                    <div style={{ fontSize: '14px', fontWeight: 800, color: isDark ? '#CBD5E1' : '#334155' }}>
                      {searchQuery ? 'No matching projects found' : 'No Project Progress Data Available'}
                    </div>
                    <div style={{ fontSize: '12px', marginTop: '4px', color: isDark ? '#94A3B8' : '#64748B' }}>
                      {searchQuery ? 'Try clearing or modifying your search query.' : ''}
                    </div>
                  </td>
                </tr>
              ) : (
                filteredAndSortedProjects.map((row, index) => {
                  const acts = row.activities || {};
                  const isCompletedProject = row.status === 'completed' || (row.overall_progress !== null && Number(row.overall_progress) >= 100);
                  const isMissing = row.status === 'missing_source';

                  const defaultRowBg = getRowBackground(row);
                  const rowClass = `spooling-progress-row ${isCompletedProject ? 'completed-row' : (isMissing ? 'missing-row' : '')}`;

                  const rowRemarksRaw = row.remarks && String(row.remarks).trim() !== '' ? String(row.remarks).trim() : '';
                  const persistedRemark = (rowRemarksRaw === '-' || rowRemarksRaw.toLowerCase() === 'null' || rowRemarksRaw.toLowerCase() === 'none') ? '' : rowRemarksRaw;
                  const currentInput = remarksState[row.id] !== undefined ? remarksState[row.id] : persistedRemark;
                  const isChanged = currentInput.trim() !== persistedRemark;
                  const isSaving = Boolean(savingState[row.id]);
                  const isSaved = Boolean(savedState[row.id]);

                  return (
                    <tr
                      key={row.id || `proj_row_${index}`}
                      className={rowClass}
                      style={{
                        backgroundColor: defaultRowBg,
                        height: '42px',
                        transition: 'background-color 0.15s ease'
                      }}
                    >
                      {/* 1. S.No */}
                      <td style={{
                        backgroundColor: defaultRowBg,
                        padding: '8px 4px',
                        fontWeight: 700,
                        fontSize: '11px',
                        color: isDark ? '#94A3B8' : '#64748B',
                        textAlign: 'center',
                        borderRight: cellBorder,
                        borderBottom: cellBorder,
                        boxSizing: 'border-box'
                      }}>
                        {index + 1}
                      </td>

                      {/* 2. Project Name - Clickable to open dashboard */}
                      <td style={{
                        backgroundColor: defaultRowBg,
                        padding: '8px 8px',
                        textAlign: 'left',
                        fontWeight: 700,
                        fontSize: '12px',
                        borderRight: cellBorder,
                        borderBottom: cellBorder,
                        boxSizing: 'border-box',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap'
                      }}>
                        <button
                          type="button"
                          onClick={() => handleProjectClick(row)}
                          title={`Click to open ${row.project_name} Dashboard`}
                          style={{
                            background: 'transparent',
                            border: 'none',
                            padding: 0,
                            margin: 0,
                            color: isDark ? '#38BDF8' : '#0288D1',
                            fontWeight: 700,
                            fontSize: '12px',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            textAlign: 'left',
                            width: '100%',
                            overflow: 'hidden'
                          }}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.textDecoration = 'underline';
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.textDecoration = 'none';
                          }}
                        >
                          <span style={{
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap'
                          }}>
                            {row.project_name}
                          </span>
                          <ExternalLink size={12} style={{ flexShrink: 0, opacity: 0.75 }} />
                        </button>
                      </td>

                      {/* 3. Overall Scope */}
                      <td style={{
                        backgroundColor: defaultRowBg,
                        padding: '8px 6px',
                        fontWeight: 700,
                        fontSize: '11.5px',
                        color: isDark ? '#F1F5F9' : '#0F172A',
                        textAlign: 'right',
                        borderRight: groupDividerBorder,
                        borderBottom: cellBorder,
                        boxSizing: 'border-box'
                      }}>
                        {row.overall_scope !== null && row.overall_scope !== undefined
                          ? formatTableNumber(row.overall_scope)
                          : '-'}
                      </td>

                      {/* 4 Activity Metric Groups (12 columns: ISO Sheets, InchDia, % w.r.t Scope) */}
                      {ACTIVITY_GROUPS.map((actGrp, grpIdx) => {
                        const actData = acts[actGrp.key] || {};
                        const pctNum = actData.progress_pct !== null && actData.progress_pct !== undefined ? Number(actData.progress_pct) : null;
                        const isCompletePct = pctNum !== null && pctNum >= 100;
                        const hasProgressPct = pctNum !== null && pctNum > 0;

                        return (
                          <React.Fragment key={`row_${index}_${actGrp.key}`}>
                            {/* ISO Sheets */}
                            <td style={{
                              backgroundColor: defaultRowBg,
                              padding: '8px 5px',
                              textAlign: 'right',
                              fontSize: '11px',
                              fontWeight: 600,
                              color: isDark ? '#E2E8F0' : '#1E293B',
                              borderRight: cellBorder,
                              borderBottom: cellBorder,
                              boxSizing: 'border-box'
                            }}>
                              {formatTableNumber(actData.iso_sheets)}
                            </td>

                            {/* InchDia */}
                            <td style={{
                              backgroundColor: defaultRowBg,
                              padding: '8px 5px',
                              textAlign: 'right',
                              fontSize: '11px',
                              fontWeight: 600,
                              color: isDark ? '#E2E8F0' : '#1E293B',
                              borderRight: cellBorder,
                              borderBottom: cellBorder,
                              boxSizing: 'border-box'
                            }}>
                              {formatTableNumber(actData.inchdia)}
                            </td>

                            {/* % w.r.t Scope */}
                            <td style={{
                              backgroundColor: defaultRowBg,
                              padding: '6px 4px',
                              textAlign: 'right',
                              borderRight: grpIdx === 3 ? groupDividerBorder : cellBorder,
                              borderBottom: cellBorder,
                              boxSizing: 'border-box'
                            }}>
                              {actData.progress_pct !== null && actData.progress_pct !== undefined ? (
                                <span style={{
                                  display: 'inline-block',
                                  padding: '2px 5px',
                                  borderRadius: '4px',
                                  fontWeight: 800,
                                  fontSize: '11px',
                                  background: isCompletePct
                                    ? (isDark ? 'rgba(34, 197, 94, 0.22)' : '#DCFCE7')
                                    : (hasProgressPct
                                        ? (isDark ? 'rgba(56, 189, 248, 0.16)' : 'rgba(2, 136, 209, 0.09)')
                                        : 'transparent'),
                                  color: isCompletePct
                                    ? (isDark ? '#4ADE80' : '#15803D')
                                    : (hasProgressPct
                                        ? (isDark ? '#38BDF8' : '#0288D1')
                                        : (isDark ? '#94A3B8' : '#64748B'))
                                }}>
                                  {formatPercentStr(actData.progress_pct, actData.is_available)}
                                </span>
                              ) : (
                                <span style={{ color: isDark ? '#64748B' : '#94A3B8', fontSize: '11px' }}>-</span>
                              )}
                            </td>
                          </React.Fragment>
                        );
                      })}

                      {/* 8. Remarks */}
                      <td style={{
                        backgroundColor: defaultRowBg,
                        padding: '6px 8px',
                        textAlign: 'left',
                        borderRight: cellBorder,
                        borderBottom: cellBorder,
                        boxSizing: 'border-box',
                        verticalAlign: 'middle'
                      }}>
                        {!isProjectAdmin ? (
                          /* Standard User View-Only Display */
                          <div style={{
                            maxHeight: '44px',
                            overflowY: 'auto',
                            lineHeight: 1.35,
                            wordBreak: 'break-word',
                            whiteSpace: 'normal',
                            fontSize: '11px',
                            color: isDark ? '#E2E8F0' : '#334155'
                          }} title={persistedRemark || '-'}>
                            {persistedRemark || '-'}
                          </div>
                        ) : (
                          /* Project Admin Editable Remarks Cell: [ Enter remarks... ] [ Save ] */
                          <div style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '5px',
                            width: '100%',
                            boxSizing: 'border-box'
                          }}>
                            <input
                              type="text"
                              value={currentInput}
                              onChange={(e) => handleRemarkChange(row.id, e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' && isChanged && !isSaving) {
                                  e.preventDefault();
                                  handleSaveRemark(row.id);
                                }
                              }}
                              placeholder="Enter remarks..."
                              disabled={isSaving}
                              title={currentInput || 'Enter remarks...'}
                              style={{
                                flex: 1,
                                minWidth: 0,
                                height: '28px',
                                padding: '4px 8px',
                                fontSize: '11.5px',
                                borderRadius: '6px',
                                border: isDark ? '1px solid rgba(255, 255, 255, 0.16)' : '1px solid #CBD5E1',
                                backgroundColor: isDark ? '#0B192C' : '#FFFFFF',
                                color: isDark ? '#F1F5F9' : '#0F172A',
                                outline: 'none',
                                boxSizing: 'border-box',
                                transition: 'border-color 0.15s ease, box-shadow 0.15s ease'
                              }}
                              onFocus={(e) => {
                                e.currentTarget.style.borderColor = '#0284C7';
                                e.currentTarget.style.boxShadow = isDark
                                  ? '0 0 0 2px rgba(2, 132, 199, 0.3)'
                                  : '0 0 0 2px rgba(2, 132, 199, 0.18)';
                              }}
                              onBlur={(e) => {
                                e.currentTarget.style.borderColor = isDark ? 'rgba(255, 255, 255, 0.16)' : '#CBD5E1';
                                e.currentTarget.style.boxShadow = 'none';
                              }}
                            />
                            <button
                              type="button"
                              onClick={() => handleSaveRemark(row.id)}
                              disabled={!isChanged || isSaving}
                              style={{
                                height: '28px',
                                padding: '0 8px',
                                fontSize: '11px',
                                fontWeight: 700,
                                borderRadius: '6px',
                                border: 'none',
                                cursor: (!isChanged || isSaving) ? 'not-allowed' : 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: '3px',
                                flexShrink: 0,
                                whiteSpace: 'nowrap',
                                background: isSaved
                                  ? '#10B981'
                                  : (!isChanged || isSaving)
                                    ? (isDark ? 'rgba(255, 255, 255, 0.08)' : '#E2E8F0')
                                    : 'linear-gradient(135deg, #0284C7 0%, #0369A1 100%)',
                                color: (!isChanged && !isSaved && !isSaving)
                                  ? (isDark ? '#64748B' : '#94A3B8')
                                  : '#FFFFFF',
                                transition: 'all 0.18s ease',
                                boxSizing: 'border-box'
                              }}
                              title={isSaved ? 'Remark Saved' : isChanged ? 'Save remark' : 'No changes to save'}
                            >
                              {isSaving ? (
                                <>
                                  <Loader2 size={11} className="spin" />
                                  <span>Saving...</span>
                                </>
                              ) : isSaved ? (
                                <>
                                  <Check size={12} />
                                  <span>Saved ✓</span>
                                </>
                              ) : (
                                <span>Save</span>
                              )}
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 4. Project-wise Progress Comparison Chart Section (Exact UI Replication) */}
      <div style={{
        marginTop: '24px',
        background: isDark ? '#0F172A' : '#FFFFFF',
        border: isDark ? '1px solid #1E293B' : '1px solid #E2E8F0',
        borderRadius: '14px',
        overflow: 'visible',
        boxShadow: isDark ? '0 4px 18px rgba(0, 0, 0, 0.45)' : '0 2px 12px rgba(15, 23, 42, 0.05)',
        padding: '18px 22px 20px',
        width: '100%',
        boxSizing: 'border-box',
        position: 'relative'
      }}>
        {/* Header Section */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px'
        }}>
          {/* Left: Icon Box + Title + Subtitle */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{
              width: '38px',
              height: '38px',
              borderRadius: '10px',
              background: isDark ? 'rgba(56, 189, 248, 0.16)' : '#E0F2FE',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: isDark ? '#38BDF8' : '#0284C7',
              flexShrink: 0
            }}>
              <BarChart2 size={19} />
            </div>
            <div>
              <div style={{
                fontSize: '18px',
                fontWeight: 800,
                color: isDark ? '#F1F5F9' : '#0F172A',
                letterSpacing: '-0.25px',
                lineHeight: 1.2
              }}>
                Project Progress Comparison
              </div>
              
            </div>
          </div>

          {/* Right: Segmented Toggle Control + Projects Badge */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              background: isDark ? '#1E293B' : '#FFFFFF',
              border: isDark ? '1px solid #334155' : '1px solid #CBD5E1',
              padding: '3px',
              borderRadius: '9px',
              gap: '2px'
            }}>
              <button
                type="button"
                onClick={() => setChartLineMode('percent')}
                style={{
                  background: chartLineMode === 'percent' ? (isDark ? '#0284C7' : '#E0F2FE') : 'transparent',
                  color: chartLineMode === 'percent' ? (isDark ? '#FFFFFF' : '#0369A1') : (isDark ? '#94A3B8' : '#475569'),
                  border: 'none',
                  borderRadius: '6px',
                  padding: '5px 12px',
                  fontSize: '12px',
                  fontWeight: chartLineMode === 'percent' ? 700 : 600,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                  whiteSpace: 'nowrap'
                }}
              >
                Progress (%)
              </button>
              <button
                type="button"
                onClick={() => setChartLineMode('cumulative')}
                style={{
                  background: chartLineMode === 'cumulative' ? (isDark ? '#0284C7' : '#E0F2FE') : 'transparent',
                  color: chartLineMode === 'cumulative' ? (isDark ? '#FFFFFF' : '#0369A1') : (isDark ? '#94A3B8' : '#475569'),
                  border: 'none',
                  borderRadius: '6px',
                  padding: '5px 12px',
                  fontSize: '12px',
                  fontWeight: chartLineMode === 'cumulative' ? 700 : 600,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                  whiteSpace: 'nowrap'
                }}
              >
                Cumulative (ID)
              </button>
            </div>

            {/* Projects Badge */}
            <div style={{
              background: isDark ? 'rgba(56, 189, 248, 0.15)' : '#F0F9FF',
              border: isDark ? '1px solid rgba(56, 189, 248, 0.3)' : '1px solid #BAE6FD',
              padding: '6px 12px',
              borderRadius: '9px',
              fontSize: '12px',
              fontWeight: 700,
              color: isDark ? '#38BDF8' : '#0369A1',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              whiteSpace: 'nowrap'
            }}>
              <Layers size={13} />
              <span>{chartData.length} {chartData.length === 1 ? 'Project' : 'Projects'}</span>
            </div>
          </div>
        </div>

        {/* Legend Section */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'flex-start',
          flexWrap: 'wrap',
          gap: '18px',
          padding: '14px 0 12px',
          borderBottom: isDark ? '1px solid #1E293B' : '1px solid #E2E8F0',
          marginBottom: '10px'
        }}>
          {COMPARISON_SERIES.map((item) => {
            const isHidden = Boolean(hiddenChartSeries[item.key]);
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => toggleChartSeries(item.key)}
                title={isHidden ? `Show ${item.label}` : `Hide ${item.label}`}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '7px',
                  background: 'transparent',
                  border: 'none',
                  padding: 0,
                  cursor: 'pointer',
                  opacity: isHidden ? 0.42 : 1,
                  textDecoration: isHidden ? 'line-through' : 'none',
                  fontSize: '11.5px',
                  fontWeight: 500,
                  color: isDark ? '#CBD5E1' : '#334155',
                  transition: 'opacity 0.15s ease'
                }}
              >
                <span style={{
                  width: '10px',
                  height: '10px',
                  borderRadius: '3px',
                  background: item.color,
                  display: 'inline-block',
                  flexShrink: 0
                }} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Main Chart Body: Left 80% Horizontal Bar Chart + Right 20% Progress (%) Panel */}
        {chartData.length === 0 ? (
          <div style={{
            padding: '56px 20px',
            textAlign: 'center',
            color: isDark ? '#94A3B8' : '#64748B'
          }}>
            <BarChart2 size={32} style={{ margin: '0 auto 12px', opacity: 0.5, color: '#0288D1' }} />
            <div style={{ fontSize: '14px', fontWeight: 700, color: isDark ? '#CBD5E1' : '#334155' }}>
              No Project Progress Data Available
            </div>
            <div style={{ fontSize: '12px', marginTop: '4px', color: isDark ? '#94A3B8' : '#64748B' }}>
              {searchQuery ? 'No projects match your search filter.' : ''}
            </div>
          </div>
        ) : (
          <div style={{ width: '100%', overflowX: 'auto' }}>
            <div style={{ minWidth: '720px', width: '100%' }}>
              {/* Top Sub-Header Row (matches Right 20% Progress (%) Header) */}
              <div style={{ display: 'flex', width: '100%', alignItems: 'flex-end' }}>
                <div style={{ width: '80%', paddingRight: '18px', boxSizing: 'border-box' }} />
                <div style={{
                  width: '20%',
                  padding: '2px 4px 10px 18px',
                  boxSizing: 'border-box',
                  borderBottom: isDark ? '1px solid #1E293B' : '1px solid #E2E8F0'
                }}>
                  <div style={{
                    fontSize: '13.5px',
                    fontWeight: 800,
                    color: isDark ? '#F1F5F9' : '#0F172A',
                    lineHeight: 1.2
                  }}>
                    {chartLineMode === 'percent' ? 'Progress (%)' : 'Cumulative (ID)'}
                  </div>
                  <div style={{
                    fontSize: '11px',
                    fontWeight: 500,
                    color: isDark ? '#94A3B8' : '#64748B',
                    marginTop: '2px'
                  }}>
                    {chartLineMode === 'percent' ? '' : ''}
                  </div>
                </div>
              </div>

              {/* Plot Rows Container (with vertical dashed grid overlay inside the bar area of Left 80%) */}
              <div style={{ position: 'relative', width: '100%' }}>
                {/* Vertical Dashed Grid Lines Overlay (aligned strictly to the bar plot area) */}
                <div
                  aria-hidden="true"
                  style={{
                    position: 'absolute',
                    top: 0,
                    bottom: 0,
                    left: 0,
                    width: '80%',
                    paddingRight: '18px',
                    boxSizing: 'border-box',
                    display: 'flex',
                    pointerEvents: 'none',
                    zIndex: 0
                  }}
                >
                  <div style={{ width: '112px', flexShrink: 0 }} />
                  <div style={{
                    flex: 1,
                    position: 'relative',
                    marginRight: '64px',
                    borderLeft: isDark ? '1px solid #475569' : '1px solid #94A3B8'
                  }}>
                    {comparisonAxis.ticks.slice(1).map((t) => {
                      const pct = comparisonAxis.axisMax > 0 ? (t / comparisonAxis.axisMax) * 100 : 0;
                      return (
                        <div
                          key={t}
                          style={{
                            position: 'absolute',
                            top: 0,
                            bottom: 0,
                            left: `${pct}%`,
                            borderLeft: isDark ? '1px dashed rgba(148, 163, 184, 0.22)' : '1px dashed #E2E8F0'
                          }}
                        />
                      );
                    })}
                  </div>
                </div>

                {/* Project Rows (Left 80% Bars + Right 20% Progress Panel aligned per row) */}
                {chartData.map((item, rowIdx) => {
                  const isLast = rowIdx === chartData.length - 1;
                  const isHovered = hoveredProjectRow?.id === item.id;
                  const visibleBars = COMPARISON_SERIES.filter((s) => !hiddenChartSeries[s.key]);
                  const barDividerColor = isDark ? '#1E293B' : '#E2E8F0';
                  const hasScope = item.hasScope;
                  const ealpsPct = item.ealpsScopePct !== null ? item.ealpsScopePct : 0;
                  const cumPct = maxCumulativeId > 0
                    ? Math.min(Math.max((item.cumulativeInchDia / maxCumulativeId) * 100, 0), 100)
                    : 0;

                  return (
                    <div
                      key={item.id}
                      onMouseEnter={() => setHoveredProjectRow(item)}
                      onMouseLeave={() => setHoveredProjectRow(null)}
                      style={{
                        display: 'flex',
                        width: '100%',
                        alignItems: 'stretch',
                        position: 'relative',
                        zIndex: 1,
                        background: isHovered
                          ? (isDark ? 'rgba(56, 189, 248, 0.05)' : 'rgba(241, 245, 249, 0.45)')
                          : 'transparent',
                        transition: 'background 0.14s ease'
                      }}
                    >
                      {/* LEFT 80%: Project Pill Label + Grouped Horizontal Bars */}
                      <div style={{
                        width: '80%',
                        paddingRight: '18px',
                        boxSizing: 'border-box',
                        display: 'flex',
                        alignItems: 'stretch'
                      }}>
                        {/* Project Pill Box */}
                        <div style={{
                          width: '112px',
                          flexShrink: 0,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          padding: '10px 14px 10px 0',
                          boxSizing: 'border-box',
                          borderBottom: !isLast ? `1px solid ${barDividerColor}` : 'none'
                        }}>
                          <button
                            type="button"
                            onClick={() => handleProjectClick(item.raw)}
                            title={`Open ${item.projectName} Dashboard`}
                            style={{
                              width: '92px',
                              padding: '7px 10px',
                              borderRadius: '7px',
                              border: 'none',
                              background: isDark ? '#1E293B' : '#F1F5F9',
                              color: isDark ? '#F1F5F9' : '#0F172A',
                              fontSize: '12.5px',
                              fontWeight: 800,
                              cursor: onOpenDashboard ? 'pointer' : 'default',
                              textAlign: 'center',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap'
                            }}
                          >
                            {item.projectName}
                          </button>
                        </div>

                        {/* Grouped Horizontal Bars Area */}
                        <div style={{
                          flex: 1,
                          paddingTop: '11px',
                          paddingBottom: '11px',
                          paddingRight: '64px',
                          boxSizing: 'border-box',
                          borderBottom: !isLast ? `1px solid ${barDividerColor}` : 'none',
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'center',
                          gap: '3px',
                          minHeight: '94px'
                        }}>
                          {visibleBars.map((series) => {
                            const val = Number(item[series.key] || 0);
                            const widthPct = comparisonAxis.axisMax > 0
                              ? Math.min(Math.max((val / comparisonAxis.axisMax) * 100, 0), 100)
                              : 0;
                            return (
                              <div
                                key={series.key}
                                style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  height: '15px',
                                  width: '100%'
                                }}
                              >
                                {val > 0 && (
                                  <div
                                    style={{
                                      width: `${widthPct}%`,
                                      height: '15px',
                                      background: series.color,
                                      borderRadius: '0 4px 4px 0',
                                      transition: 'width 0.28s ease',
                                      flexShrink: 0
                                    }}
                                  />
                                )}
                                <span style={{
                                  marginLeft: '6px',
                                  fontSize: '11px',
                                  fontWeight: 600,
                                  color: isDark ? '#CBD5E1' : '#0F172A',
                                  lineHeight: 1,
                                  whiteSpace: 'nowrap'
                                }}>
                                  {formatIndianNumber(val)}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* RIGHT 20%: Progress (%) Side Panel */}
                      <div style={{
                        width: '20%',
                        padding: '12px 4px 12px 18px',
                        boxSizing: 'border-box',
                        borderBottom: !isLast ? `1px solid ${barDividerColor}` : 'none',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'center'
                      }}>
                        {chartLineMode === 'percent' ? (
                          hasScope ? (
                            <>
                              <div style={{
                                fontSize: '17px',
                                fontWeight: 800,
                                color: isDark ? '#F1F5F9' : '#0F172A',
                                lineHeight: 1.2,
                                marginBottom: '8px'
                              }}>
                                {formatPercentage(ealpsPct, { decimals: 1 })}
                              </div>
                              <div style={{
                                width: '100%',
                                height: '8px',
                                borderRadius: '999px',
                                background: isDark ? '#1E293B' : '#E2E8F0',
                                overflow: 'hidden'
                              }}>
                                <div style={{
                                  width: `${ealpsPct}%`,
                                  height: '100%',
                                  borderRadius: '999px',
                                  background: '#10B981',
                                  transition: 'width 0.3s ease'
                                }} />
                              </div>
                            </>
                          ) : (
                            <>
                              <div style={{
                                fontSize: '17px',
                                fontWeight: 800,
                                color: isDark ? '#F1F5F9' : '#0F172A',
                                lineHeight: 1.15
                              }}>
                                —
                              </div>
                              <div style={{
                                fontSize: '11px',
                                fontWeight: 500,
                                color: isDark ? '#94A3B8' : '#64748B',
                                marginTop: '2px',
                                marginBottom: '7px'
                              }}>
                                No scope set
                              </div>
                              <div style={{
                                width: '100%',
                                height: '8px',
                                borderRadius: '999px',
                                background: isDark ? '#1E293B' : '#CBD5E1',
                                opacity: isDark ? 1 : 0.7
                              }} />
                            </>
                          )
                        ) : (
                          <>
                            <div style={{
                              fontSize: '15px',
                              fontWeight: 800,
                              color: isDark ? '#F1F5F9' : '#0F172A',
                              lineHeight: 1.2,
                              marginBottom: '8px'
                            }}>
                              {formatIndianNumber(item.cumulativeInchDia)} ID
                            </div>
                            <div style={{
                              width: '100%',
                              height: '8px',
                              borderRadius: '999px',
                              background: isDark ? '#1E293B' : '#E2E8F0',
                              overflow: 'hidden'
                            }}>
                              <div style={{
                                width: `${cumPct}%`,
                                height: '100%',
                                borderRadius: '999px',
                                background: '#0284C7',
                                transition: 'width 0.3s ease'
                              }} />
                            </div>
                          </>
                        )}
                      </div>

                      {/* Hover Tooltip Overlay (non-intrusive, shown only on hover) */}
                      {isHovered && (
                        <div style={{
                          position: 'absolute',
                          right: '21%',
                          top: '50%',
                          transform: 'translateY(-50%)',
                          zIndex: 25,
                          background: isDark ? '#0B192C' : '#FFFFFF',
                          border: isDark ? '1px solid rgba(56, 189, 248, 0.3)' : '1px solid #CBD5E1',
                          borderRadius: '8px',
                          padding: '10px 14px',
                          boxShadow: '0 8px 24px rgba(15, 23, 42, 0.16)',
                          fontSize: '11.5px',
                          color: isDark ? '#F1F5F9' : '#0F172A',
                          minWidth: '245px',
                          pointerEvents: 'none'
                        }}>
                          <div style={{
                            fontWeight: 800,
                            fontSize: '12.5px',
                            color: isDark ? '#38BDF8' : '#0288D1',
                            marginBottom: '6px',
                            borderBottom: isDark ? '1px solid rgba(255,255,255,0.1)' : '1px solid #E2E8F0',
                            paddingBottom: '5px'
                          }}>
                            Project: {item.projectName}
                          </div>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px' }}>
                              <span style={{ color: '#3B82F6', fontWeight: 700 }}>Overall Scope:</span>
                              <span style={{ fontWeight: 800 }}>{formatTooltipId(item.rawScope)}</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px' }}>
                              <span style={{ color: '#06B6D4', fontWeight: 700 }}>Engineering Received:</span>
                              <span style={{ fontWeight: 800 }}>{formatTooltipId(item.rawEngineeringReceived)}</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px' }}>
                              <span style={{ color: '#F59E0B', fontWeight: 700 }}>Field Markup Received:</span>
                              <span style={{ fontWeight: 800 }}>{formatTooltipId(item.rawFieldMarkupReceived)}</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px' }}>
                              <span style={{ color: '#10B981', fontWeight: 700 }}>Spooling Completed:</span>
                              <span style={{ fontWeight: 800 }}>{formatTooltipId(item.rawSpoolingCompleted)}</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px' }}>
                              <span style={{ color: '#8B5CF6', fontWeight: 700 }}>eALPS Completed:</span>
                              <span style={{ fontWeight: 800 }}>{formatTooltipId(item.rawEalpsCompleted)}</span>
                            </div>
                            <div style={{
                              marginTop: '4px',
                              paddingTop: '5px',
                              borderTop: isDark ? '1px dashed rgba(255,255,255,0.15)' : '1px dashed #CBD5E1',
                              display: 'flex',
                              justifyContent: 'space-between',
                              gap: '12px'
                            }}>
                              <span style={{ color: '#10B981', fontWeight: 800 }}>eALPS vs Scope:</span>
                              <span style={{ fontWeight: 800, color: '#10B981' }}>
                                {hasScope ? formatPercentage(ealpsPct, { decimals: 1 }) : 'No scope set'}
                              </span>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* X-Axis Scale Bottom Row (Strictly inside Left 80% plot area) */}
              <div style={{ display: 'flex', width: '100%' }}>
                <div style={{
                  width: '80%',
                  paddingRight: '18px',
                  boxSizing: 'border-box',
                  display: 'flex'
                }}>
                  <div style={{ width: '112px', flexShrink: 0 }} />
                  <div style={{ flex: 1, marginRight: '64px' }}>
                    <div style={{
                      position: 'relative',
                      borderTop: isDark ? '1px solid #475569' : '1px solid #94A3B8',
                      height: '24px'
                    }}>
                      {comparisonAxis.ticks.map((t) => {
                        const pct = comparisonAxis.axisMax > 0 ? (t / comparisonAxis.axisMax) * 100 : 0;
                        return (
                          <div
                            key={t}
                            style={{
                              position: 'absolute',
                              left: `${pct}%`,
                              top: 0,
                              transform: 'translateX(-50%)',
                              display: 'flex',
                              flexDirection: 'column',
                              alignItems: 'center'
                            }}
                          >
                            <span style={{
                              width: '1px',
                              height: '5px',
                              background: isDark ? '#475569' : '#94A3B8',
                              display: 'block'
                            }} />
                            <span style={{
                              marginTop: '3px',
                              fontSize: '11px',
                              fontWeight: 500,
                              color: isDark ? '#94A3B8' : '#334155',
                              whiteSpace: 'nowrap'
                            }}>
                              {formatIndianNumber(t)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                    <div style={{
                      textAlign: 'center',
                      fontSize: '11.5px',
                      fontWeight: 600,
                      color: isDark ? '#94A3B8' : '#334155',
                      marginTop: '4px'
                    }}>
                      Inch Dia
                    </div>
                  </div>
                </div>
                <div style={{ width: '20%' }} />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Top-Right Floating Toast Notification */}
      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}
