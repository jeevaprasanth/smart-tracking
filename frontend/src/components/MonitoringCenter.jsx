import React, { useState, useEffect } from 'react';
import {
  Activity, RefreshCw, FolderArchive, Layers, Clock,
  ArrowRight, Trash2, AlertCircle, CheckCircle2, AlertTriangle,
  PlusCircle, Target, Sparkles, Search, ArrowUpDown, X, FileSpreadsheet, Eye, Image as ImageIcon
} from 'lucide-react';
import { formatWholeNumber, AnimatedNumber } from './KpiCards.jsx';
import { formatISTDateTime } from '../utils/dateTime.js';
import ProjectCardItem from './ProjectCardItem.jsx';
import ProjectInfoModal from './ProjectInfoModal.jsx';
import StaticCpscHeroPanel from './StaticCpscHeroPanel.jsx';
import { getApiBase } from '../config/api.js';

export default function MonitoringCenter({
  dashboards = [],
  onOpenDashboard,
  onRefreshDashboard,
  onDeleteDashboard,
  onRenameDashboard,
  onUpdateImage,
  onNavigateToCreate,
  authToken,
  apiBase = getApiBase(),
  openingDashboardId,
  currentUser = null
}) {
  const [refreshingId, setRefreshingId] = useState(null);
  const [dashboardStatuses, setDashboardStatuses] = useState({});
  const [checkingStatuses, setCheckingStatuses] = useState(false);
  const [lastCheckTime, setLastCheckTime] = useState(() => new Date());
  const [isSystemOnline, setIsSystemOnline] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('updated_desc');

  // Modal states for View Info, Rename, and Update Image
  const [infoModalDashboard, setInfoModalDashboard] = useState(null);

  // Helper to format the latest Check Disk Updates timestamp
  const formatLastCheck = (date) => {
    if (!date) return { time: '—', date: '—' };
    try {
      const d = date instanceof Date ? date : new Date(date);
      if (isNaN(d.getTime())) return { time: '—', date: '—' };

      const formatter = new Intl.DateTimeFormat('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
      });

      const parts = formatter.formatToParts(d);
      let day = '', month = '', year = '', hour = '', minute = '', dayPeriod = '';

      for (const part of parts) {
        if (part.type === 'day') day = part.value;
        else if (part.type === 'month') month = part.value;
        else if (part.type === 'year') year = part.value;
        else if (part.type === 'hour') hour = part.value;
        else if (part.type === 'minute') minute = part.value;
        else if (part.type === 'dayPeriod') dayPeriod = part.value.toUpperCase();
      }

      const paddedDay = day.padStart(2, '0');
      const paddedHour = hour.padStart(2, '0');
      const paddedMinute = minute.padStart(2, '0');

      return {
        time: `${paddedHour}:${paddedMinute} ${dayPeriod}`,
        date: `${paddedDay}-${month}-${year}`
      };
    } catch (e) {
      return { time: '—', date: '—' };
    }
  };

  // Fetch status for all dashboards (single batch request for instant response)
  const checkStatuses = async () => {
    setCheckingStatuses(true);
    try {
      if (!dashboards || dashboards.length === 0) {
        try {
          const healthRes = await fetch(`${apiBase}/health`);
          if (healthRes.ok) {
            setIsSystemOnline(true);
            setLastCheckTime(new Date());
          } else {
            setIsSystemOnline(false);
          }
        } catch {
          setIsSystemOnline(false);
        }
        return;
      }

      if (!authToken) return;

      const res = await fetch(`${apiBase}/dashboards/statuses`, {
        headers: { 'Authorization': `Bearer ${authToken}` }
      });
      if (res.ok) {
        const json = await res.json();
        if (json.statuses) {
          setDashboardStatuses(json.statuses);
        }
        setIsSystemOnline(true);
        setLastCheckTime(new Date());
      } else {
        setIsSystemOnline(false);
      }
    } catch (e) {
      setIsSystemOnline(false);
    } finally {
      setCheckingStatuses(false);
    }
  };

  useEffect(() => {
    checkStatuses();
  }, [dashboards.length, authToken]);

  const handleRefreshClick = async (dash) => {
    setRefreshingId(dash.id);
    try {
      if (onRefreshDashboard) {
        await onRefreshDashboard(dash.id, dash.name);
      }
      setTimeout(() => {
        checkStatuses();
      }, 500);
    } finally {
      setRefreshingId(null);
    }
  };

  // Metrics derived from actual dashboard statuses
  const totalMonitored = dashboards?.length || 0;
  const updatesCount = dashboards?.filter(d => dashboardStatuses[d.id]?.has_updates).length || 0;
  const upToDateCount = dashboards?.filter(d => {
    const s = dashboardStatuses[d.id];
    return s && !s.has_updates && s.folder_exists && s.all_files_exist;
  }).length || 0;

  // Render the compact LIVE MONITORING summary directly on the dark-blue background
  const renderLiveMonitoringSummary = () => {
    const checkInfo = formatLastCheck(lastCheckTime);
    const hasUpdates = updatesCount > 0;

    return (
      <div style={{
        marginTop: '28px',
        paddingRight: '12px'
      }}>
        {/* Header & Status Row */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '8px',
          marginBottom: '10px'
        }}>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '7px'
          }}>
            <Activity size={13} style={{ color: '#38BDF8' }} />
            <span style={{
              fontSize: '11px',
              fontWeight: 800,
              letterSpacing: '1.4px',
              textTransform: 'uppercase',
              color: '#38BDF8'
            }}>
              LIVE MONITORING
            </span>
          </div>

          {/* System Online / Offline Indicator */}
          <div style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            fontSize: '11px',
            fontWeight: 600,
            color: isSystemOnline ? '#34D399' : '#F87171'
          }}>
            <span style={{
              width: '6px',
              height: '6px',
              borderRadius: '50%',
              backgroundColor: isSystemOnline ? '#10B981' : '#EF4444',
              boxShadow: isSystemOnline ? '0 0 8px rgba(16, 185, 129, 0.7)' : '0 0 8px rgba(239, 68, 68, 0.7)',
              display: 'inline-block'
            }} />
            <span>{isSystemOnline ? 'System Online' : 'Service Offline'}</span>
          </div>
        </div>

        {/* Subtle Divider */}
        <div style={{
          height: '1px',
          backgroundColor: 'rgba(255, 255, 255, 0.12)',
          marginBottom: '16px'
        }} />

        {/* 2-Column Compact Metrics Grid */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: '16px 20px'
        }}>
          {/* Metric 1: ACTIVE */}
          <div>
            <div style={{
              fontSize: '10px',
              fontWeight: 700,
              letterSpacing: '0.8px',
              color: '#7DD3FC',
              textTransform: 'uppercase'
            }}>
              ACTIVE
            </div>
            <div style={{
              fontSize: '22px',
              fontWeight: 800,
              color: '#FFFFFF',
              lineHeight: 1.15,
              marginTop: '4px',
              fontVariantNumeric: 'tabular-nums'
            }}>
              {totalMonitored}
            </div>
          </div>

          {/* Metric 2: SYNCED */}
          <div>
            <div style={{
              fontSize: '10px',
              fontWeight: 700,
              letterSpacing: '0.8px',
              color: '#7DD3FC',
              textTransform: 'uppercase'
            }}>
              SYNCED
            </div>
            <div style={{
              fontSize: '22px',
              fontWeight: 800,
              color: '#FFFFFF',
              lineHeight: 1.15,
              marginTop: '4px',
              fontVariantNumeric: 'tabular-nums'
            }}>
              {upToDateCount}
            </div>
          </div>

          {/* Metric 3: UPDATES */}
          <div>
            <div style={{
              fontSize: '10px',
              fontWeight: 700,
              letterSpacing: '0.8px',
              color: '#7DD3FC',
              textTransform: 'uppercase'
            }}>
              UPDATES
            </div>
            <div style={{
              fontSize: '22px',
              fontWeight: 800,
              color: hasUpdates ? '#FBBF24' : '#34D399',
              lineHeight: 1.15,
              marginTop: '4px',
              fontVariantNumeric: 'tabular-nums'
            }}>
              {updatesCount}
            </div>
          </div>

          {/* Metric 4: LAST CHECK */}
          <div>
            <div style={{
              fontSize: '10px',
              fontWeight: 700,
              letterSpacing: '0.8px',
              color: '#7DD3FC',
              textTransform: 'uppercase'
            }}>
              LAST CHECK
            </div>
            <div style={{
              marginTop: '4px',
              lineHeight: 1.2
            }}>
              <div style={{
                fontSize: '13.5px',
                fontWeight: 700,
                color: '#FFFFFF',
                letterSpacing: '0.2px'
              }}>
                {checkInfo.time}
              </div>
              <div style={{
                fontSize: '10.5px',
                fontWeight: 600,
                color: '#94A3B8',
                marginTop: '2px'
              }}>
                {checkInfo.date}
              </div>
            </div>
          </div>
        </div>

        {/* Optional Subtle Status Line */}
        <div style={{
          marginTop: '16px',
          paddingTop: '12px',
          borderTop: '1px solid rgba(255, 255, 255, 0.08)',
          display: 'flex',
          alignItems: 'center',
          gap: '7px',
          fontSize: '11px',
          fontWeight: 600,
          color: hasUpdates ? '#FDE68A' : '#A7F3D0'
        }}>
          <span style={{
            width: '6px',
            height: '6px',
            borderRadius: '50%',
            backgroundColor: hasUpdates ? '#F59E0B' : '#10B981',
            display: 'inline-block',
            flexShrink: 0
          }} />
          <span>
            {hasUpdates ? 'Project Updates Available' : 'All Project Dashboards Up To Date'}
          </span>
        </div>
      </div>
    );
  };

  if (!dashboards || dashboards.length === 0) {
    return (
      <div className="fade-in" style={{ padding: '0 0 24px 0', position: 'relative' }}>
        {/* 2-Column layout: Left Static CPSC Branding (Directly on Deep Teal Background) + Right Empty State */}
        <div className="cpsc-dashboard-main-grid">
          <StaticCpscHeroPanel>
            {renderLiveMonitoringSummary()}
          </StaticCpscHeroPanel>
          <div className="cpsc-projects-area">
            {/* Header Section */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '14px',
              marginBottom: '20px'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{
                  background: 'rgba(13, 148, 136, 0.14)',
                  color: '#0D9488',
                  padding: '8px',
                  borderRadius: '11px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  border: '1px solid rgba(13, 148, 136, 0.25)'
                }}>
                  <Activity size={20} />
                </div>
                <div>
                  <h2 style={{ fontSize: '20px', fontWeight: 800, color: 'var(--text-primary)', margin: 0, letterSpacing: '-0.4px' }}>
                    Monitoring Center
                  </h2>
                  
                </div>
              </div>
            </div>
            <div style={{
              background: 'var(--bg-card)',
              border: '1.5px dashed var(--border-color)',
              borderRadius: '22px',
              padding: '60px 32px',
              textAlign: 'center',
              boxShadow: 'var(--shadow-card)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '16px',
              height: '100%',
              minHeight: '420px',
              boxSizing: 'border-box'
            }}>
              <div style={{
                width: '64px',
                height: '64px',
                borderRadius: '20px',
                background: 'rgba(13, 148, 136, 0.12)',
                color: '#0D9488',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 4px 14px rgba(13, 148, 136, 0.2)'
              }}>
                <Activity size={32} />
              </div>
              <div>
                <h3 style={{ fontSize: '20px', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 8px 0' }}>
                  No Projects Being Monitored
                </h3>
                <p style={{ fontSize: '13.5px', color: 'var(--text-muted)', lineHeight: 1.6, margin: 0, maxWidth: '440px' }}>
                  No saved project dashboards found to monitor yet. Select a project folder to create your first dashboard.
                </p>
              </div>
              {onNavigateToCreate && (
                <button
                  type="button"
                  onClick={onNavigateToCreate}
                  style={{
                    background: 'linear-gradient(135deg, #0F766E 0%, #0D9488 50%, #0284C7 100%)',
                    color: '#FFFFFF',
                    border: 'none',
                    borderRadius: '12px',
                    padding: '12px 24px',
                    fontSize: '14px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    boxShadow: '0 4px 14px rgba(13, 148, 136, 0.35)',
                    marginTop: '8px'
                  }}
                >
                  <PlusCircle size={17} />
                  <span>Create First Project Dashboard</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Filter cards by search
  const filteredDashboards = dashboards.filter((d) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    const nameMatch = (d.name || '').toLowerCase().includes(q);
    const projMatch = (d.project_name || '').toLowerCase().includes(q);
    const fileMatch = Array.isArray(d.file_paths) && d.file_paths.some(fp => fp.toLowerCase().includes(q));
    return nameMatch || projMatch || fileMatch;
  });

  // Sort cards
  const sortedDashboards = [...filteredDashboards].sort((a, b) => {
    if (sortBy === 'updated_desc') {
      const timeA = new Date(a.last_refreshed_at || a.updated_at || a.created_at || 0).getTime();
      const timeB = new Date(b.last_refreshed_at || b.updated_at || b.created_at || 0).getTime();
      return timeB - timeA;
    }
    if (sortBy === 'created_desc') {
      const timeA = new Date(a.created_at || 0).getTime();
      const timeB = new Date(b.created_at || 0).getTime();
      return timeB - timeA;
    }
    if (sortBy === 'name_asc') {
      return (a.name || '').localeCompare(b.name || '');
    }
    if (sortBy === 'project_asc') {
      return (a.project_name || '').localeCompare(b.project_name || '');
    }
    return 0;
  });

  return (
    <div className="fade-in" style={{ padding: '0 0 24px 0', position: 'relative' }}>
      {/* 2-Column Grid: Left Static CPSC Branding (Directly on Deep Teal Background) + Right Monitoring Content */}
      <div className="cpsc-dashboard-main-grid">
        {/* =========================================================================
            LEFT COLUMN: STATIC CPSC BRANDING (DIRECTLY ON BACKGROUND, NO CARD)
            ========================================================================= */}
        <StaticCpscHeroPanel>
          {renderLiveMonitoringSummary()}
        </StaticCpscHeroPanel>

        {/* =========================================================================
            RIGHT COLUMN: MONITORING KPI SUMMARY, CONTROLS & PROJECT TRACK
            ========================================================================= */}
        <div className="cpsc-projects-area">
          {/* Header Section */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '14px',
            marginBottom: '16px'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <div style={{
                background: 'rgba(13, 148, 136, 0.14)',
                color: '#0D9488',
                padding: '8px',
                borderRadius: '11px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                border: '1px solid rgba(13, 148, 136, 0.25)'
              }}>
                <Activity size={20} />
              </div>
              <div>
                <h2 style={{ fontSize: '20px', fontWeight: 800, color: 'var(--text-primary)', margin: 0, letterSpacing: '-0.4px' }}>
                  Monitoring Center
                </h2>
                
              </div>
            </div>
          </div>

          {/* 3 Summary Stat Cards */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: '14px',
            marginBottom: '18px'
          }}>
            {/* Monitored Dashboards */}
            <div className="colorful-kpi-card kpi-gradient-purple kpi-stagger-1 card-hover-elevate" style={{ padding: '14px 16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                <span style={{ fontSize: '10.5px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.6px', opacity: 0.9 }}>
                  Monitored Cards
                </span>
                <div className="colorful-icon-box colorful-icon-box-white" style={{ width: '32px', height: '32px' }}>
                  <Activity size={16} />
                </div>
              </div>
              <div>
                <div style={{ fontSize: '24px', fontWeight: 800, lineHeight: 1.15, letterSpacing: '-0.5px' }}>
                  <AnimatedNumber value={totalMonitored} />
                </div>
                <span style={{ fontSize: '10.5px', opacity: 0.85, marginTop: '3px', display: 'block' }}>
                  Active Project Dashboards
                </span>
              </div>
            </div>

            {/* Up To Date */}
            <div className="colorful-kpi-card kpi-gradient-green kpi-stagger-2 card-hover-elevate" style={{ padding: '14px 16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                <span style={{ fontSize: '10.5px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.6px', opacity: 0.9 }}>
                  Synced
                </span>
                <div className="colorful-icon-box colorful-icon-box-white" style={{ width: '32px', height: '32px' }}>
                  <CheckCircle2 size={16} />
                </div>
              </div>
              <div>
                <div style={{ fontSize: '24px', fontWeight: 800, lineHeight: 1.15, letterSpacing: '-0.5px' }}>
                  <AnimatedNumber value={upToDateCount} />
                </div>
                <span style={{ fontSize: '10.5px', opacity: 0.85, marginTop: '3px', display: 'block' }}>
                  Files In-Sync On Disk
                </span>
              </div>
            </div>

            {/* Updates Detected */}
            <div className="colorful-kpi-card kpi-gradient-orange kpi-stagger-3 card-hover-elevate" style={{ padding: '14px 16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                <span style={{ fontSize: '10.5px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.6px', opacity: 0.9 }}>
                  Updates Detected
                </span>
                <div className="colorful-icon-box colorful-icon-box-white" style={{ width: '32px', height: '32px' }}>
                  <AlertTriangle size={16} />
                </div>
              </div>
              <div>
                <div style={{ fontSize: '24px', fontWeight: 800, lineHeight: 1.15, letterSpacing: '-0.5px' }}>
                  <AnimatedNumber value={updatesCount} />
                </div>
                <span style={{ fontSize: '10.5px', opacity: 0.85, marginTop: '3px', display: 'block' }}>
                  {updatesCount > 0 ? 'Requires Excel Refresh' : 'All Dashboards Up To Date'}
                </span>
              </div>
            </div>
          </div>
          {/* Filter & Sort Bar (Spanning Full Available Width) */}
          <div className="glass-controls-bar" style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px',
            marginBottom: '20px',
            padding: '10px 16px',
            borderRadius: '16px',
            width: '100%',
            boxSizing: 'border-box'
          }}>
            {/* Search Input - Intelligently consumes available space */}
            <div style={{ position: 'relative', flex: '1 1 220px', minWidth: '180px' }}>
              <Search size={15} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#0D9488' }} />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search cards by project, name, file..."
                style={{
                  width: '100%',
                  padding: '8px 12px 8px 34px',
                  borderRadius: '10px',
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border-color)',
                  color: 'var(--text-primary)',
                  fontSize: '13px',
                  outline: 'none',
                  boxSizing: 'border-box'
                }}
              />
            </div>

            {/* Right Meta Controls: Sort, Count */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginLeft: 'auto' }}>
              {/* Sort Dropdown */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <ArrowUpDown size={13} style={{ color: '#0D9488' }} />
                <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)' }}>Sort:</span>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  style={{
                    padding: '6px 10px',
                    borderRadius: '9px',
                    background: 'var(--bg-dropdown)',
                    border: '1px solid var(--border-dropdown)',
                    color: 'var(--text-primary)',
                    fontSize: '12px',
                    fontWeight: 600,
                    outline: 'none',
                    cursor: 'pointer'
                  }}
                >
                  <option value="updated_desc">Latest Refreshed</option>
                  <option value="created_desc">Created Date</option>
                  <option value="name_asc">Card Name (A-Z)</option>
                  <option value="project_asc">Project Name (A-Z)</option>
                </select>
              </div>

              {/* Count Badge */}
              <div style={{
                background: 'var(--bg-card)',
                border: '1px solid var(--border-color)',
                padding: '5px 11px',
                borderRadius: '16px',
                fontSize: '11.5px',
                fontWeight: 700,
                color: 'var(--text-secondary)',
                display: 'flex',
                alignItems: 'center',
                gap: '5px'
              }}>
                <Layers size={12} style={{ color: '#0D9488' }} />
                <span>{filteredDashboards.length} {filteredDashboards.length === 1 ? 'Project' : 'Projects'}</span>
              </div>
            </div>
          </div>

          {/* Responsive Project Cards Grid (Vertical Multi-Row, No Horizontal Scroll) */}
          <div className="cpsc-projects-grid">
            {sortedDashboards.length > 0 ? (
              sortedDashboards.map((dash, idx) => (
                <ProjectCardItem
                  key={dash.id}
                  cardIndex={idx}
                  dashboard={dash}
                  statusInfo={dashboardStatuses[dash.id]}
                  isRefreshing={refreshingId === dash.id}
                  isOpening={openingDashboardId === dash.id}
                  isAnyOpening={Boolean(openingDashboardId)}
                  onOpen={onOpenDashboard}
                  onRefresh={handleRefreshClick}
                  onViewDetails={(d) => setInfoModalDashboard(d)}
                  onDelete={onDeleteDashboard}
                  isMonitoring={true}
                  layout="horizontal-hero"
                  currentUser={currentUser}
                />
              ))
            ) : (
              <div style={{
                gridColumn: '1 / -1',
                width: '100%',
                padding: '60px 24px',
                textAlign: 'center',
                background: 'var(--bg-card)',
                borderRadius: '20px',
                border: '1px solid var(--border-color)',
                color: 'var(--text-muted)'
              }}>
                No project cards match your search criteria.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Project Information Modal (matching Delete Dashboard modal design system) */}
      <ProjectInfoModal
        isOpen={!!infoModalDashboard}
        dashboard={infoModalDashboard}
        statusInfo={infoModalDashboard ? dashboardStatuses[infoModalDashboard.id] : null}
        onClose={() => setInfoModalDashboard(null)}
      />
    </div>
  );
}
