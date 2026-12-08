import React, { useState } from 'react';
import {
  Bookmark, Layers, CheckCircle2, Search, ArrowUpDown,
  FolderSearch, Sparkles, Loader2
} from 'lucide-react';
import ProjectCardItem from './ProjectCardItem.jsx';
import StaticCpscHeroPanel from './StaticCpscHeroPanel.jsx';

export default function SavedDashboards({
  dashboards = [],
  onOpenDashboard,
  onDeleteDashboard,
  onRenameDashboard,
  onViewInfo,
  onUpdateImage,
  onSelectProjectFolder,
  isLoading,
  isLoadingDashboards = false,
  openingDashboardId,
  isUser = false,
  title = null,
  currentUser = null
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('updated_desc');

  // =========================================================================
  // INITIAL LOADING STATE (Wait cleanly while dashboards load)
  // =========================================================================
  if ((!dashboards || dashboards.length === 0) && isLoadingDashboards && isUser) {
    return (
      <div style={{
        textAlign: 'center',
        padding: '80px 24px',
        background: 'var(--bg-card)',
        borderRadius: '20px',
        border: '1px solid var(--border-color)',
        maxWidth: '540px',
        margin: '60px auto',
        boxShadow: 'var(--shadow-sm)'
      }}>
        <div style={{
          width: '60px',
          height: '60px',
          borderRadius: '16px',
          background: 'rgba(6, 182, 212, 0.12)',
          color: '#06B6D4',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          margin: '0 auto 18px'
        }}>
          <Loader2 size={28} className="spin" />
        </div>
        <h3 style={{ fontSize: '19px', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '8px' }}>
          Connecting to Analytics Engine...
        </h3>
        <p style={{ fontSize: '13.5px', color: 'var(--text-muted)', lineHeight: 1.6, margin: 0 }}>
          Loading saved project dashboards...
        </p>
      </div>
    );
  }

  // =========================================================================
  // STANDARD USER EMPTY STATE
  // =========================================================================
  if ((!dashboards || dashboards.length === 0) && isUser) {
    return (
      <div style={{
        textAlign: 'center',
        padding: '80px 24px',
        background: 'var(--bg-card)',
        borderRadius: '20px',
        border: '1px solid var(--border-color)',
        maxWidth: '540px',
        margin: '60px auto',
        boxShadow: 'var(--shadow-sm)'
      }}>
        <div style={{
          width: '60px',
          height: '60px',
          borderRadius: '16px',
          background: 'rgba(13, 148, 136, 0.12)',
          color: '#0D9488',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          margin: '0 auto 18px',
          boxShadow: '0 4px 14px rgba(13, 148, 136, 0.2)'
        }}>
          <Bookmark size={28} />
        </div>
        <h3 style={{ fontSize: '19px', fontWeight: 800, color: 'var(--text-primary)', marginBottom: '8px' }}>
          No Dashboards Available
        </h3>
        <p style={{ fontSize: '13.5px', color: 'var(--text-muted)', lineHeight: 1.6, margin: 0 }}>
          There are currently no published project dashboards assigned to your account.<br />
          Please contact your system administrator to get dashboard access.
        </p>
      </div>
    );
  }

  const uniqueProjects = Array.from(new Set(dashboards.map(d => d.project_name).filter(Boolean)));

  // Filter cards by search
  const filteredDashboards = dashboards.filter((d) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    const nameMatch = (d.name || '').toLowerCase().includes(q);
    const projMatch = (d.project_name || '').toLowerCase().includes(q);
    const fileMatch = Array.isArray(d.file_paths) && d.file_paths.some(fp => fp.toLowerCase().includes(q));
    return nameMatch || projMatch || fileMatch;
  });

  // Sort cards (Default: Latest Updated / Newest first, with created_at and id fallback for stable deterministic ordering)
  const sortedDashboards = [...filteredDashboards].sort((a, b) => {
    if (sortBy === 'updated_desc') {
      const timeA = new Date(a.updated_at || a.last_refreshed_at || a.created_at || 0).getTime();
      const timeB = new Date(b.updated_at || b.last_refreshed_at || b.created_at || 0).getTime();
      if (timeB !== timeA) return timeB - timeA;
      return (b.id || 0) - (a.id || 0);
    }
    if (sortBy === 'created_desc') {
      const timeA = new Date(a.created_at || 0).getTime();
      const timeB = new Date(b.created_at || 0).getTime();
      if (timeB !== timeA) return timeB - timeA;
      return (b.id || 0) - (a.id || 0);
    }
    if (sortBy === 'name_asc') {
      const cmp = (a.name || '').localeCompare(b.name || '');
      if (cmp !== 0) return cmp;
      return (b.id || 0) - (a.id || 0);
    }
    if (sortBy === 'project_asc') {
      const cmp = (a.project_name || '').localeCompare(b.project_name || '');
      if (cmp !== 0) return cmp;
      return (b.id || 0) - (a.id || 0);
    }
    return (b.id || 0) - (a.id || 0);
  });

  // =========================================================================
  // STANDARD USER VIEW (View-Only Grid)
  // =========================================================================
  if (isUser) {
    return (
      <div className="project-cards-canvas fade-in">
        {/* Top Header */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '14px',
          marginBottom: '20px'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{
              background: 'rgba(13, 148, 136, 0.14)',
              color: '#0D9488',
              padding: '9px',
              borderRadius: '12px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              border: '1px solid rgba(13, 148, 136, 0.25)'
            }}>
              <Bookmark size={21} />
            </div>
            <div>
              <h3 style={{ fontSize: '19px', fontWeight: 800, color: 'var(--text-primary)', margin: 0, letterSpacing: '-0.3px' }}>
                {title || 'Available Dashboards'}
              </h3>
            </div>
          </div>

          <div style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border-color)',
            padding: '7px 13px',
            borderRadius: '20px',
            fontSize: '12px',
            fontWeight: 700,
            color: 'var(--text-secondary)',
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            boxShadow: 'var(--shadow-sm)'
          }}>
            <Layers size={13} style={{ color: '#0D9488' }} />
            <span>{uniqueProjects.length} {uniqueProjects.length === 1 ? 'Project' : 'Projects'}</span>
          </div>
        </div>

        {/* Filter & Sort Bar */}
        <div className="glass-controls-bar" style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px',
          marginBottom: '22px',
          padding: '12px 18px',
          borderRadius: '16px'
        }}>
          <div style={{ position: 'relative', flex: '1 1 240px', maxWidth: '380px' }}>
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

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <ArrowUpDown size={14} style={{ color: '#0D9488' }} />
            <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)' }}>Sort by:</span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              style={{
                padding: '7px 12px',
                borderRadius: '10px',
                background: 'var(--bg-dropdown)',
                border: '1px solid var(--border-dropdown)',
                color: 'var(--text-primary)',
                fontSize: '12.5px',
                fontWeight: 600,
                outline: 'none',
                cursor: 'pointer'
              }}
            >
              <option value="updated_desc">Latest Updated</option>
              <option value="created_desc">Created Date</option>
              <option value="name_asc">Card Name (A-Z)</option>
              <option value="project_asc">Project Name (A-Z)</option>
            </select>
          </div>
        </div>

        {/* User View Cards Grid */}
        <div className="saved-project-cards-grid">
          {sortedDashboards.map((dash, idx) => (
            <ProjectCardItem
              key={dash.id}
              cardIndex={idx}
              dashboard={dash}
              isOpening={openingDashboardId === dash.id}
              isAnyOpening={Boolean(openingDashboardId || isLoading)}
              onOpen={onOpenDashboard}
              isMonitoring={false}
              layout="compact"
              currentUser={currentUser}
            />
          ))}
        </div>
      </div>
    );
  }

  // =========================================================================
  // ADMIN CREATE DASHBOARD VIEW: STATIC CPSC HERO + HORIZONTALLY SCROLLABLE CARDS
  // =========================================================================
  return (
    <div className="fade-in" style={{ padding: '0 0 24px 0', position: 'relative' }}>
      {/* Main Grid: Left Static CPSC Branding (Directly on Background, Zero Box/Container) + Right Horizontally Scrollable Project Track */}
      <div className="cpsc-dashboard-main-grid">
        {/* =========================================================================
            LEFT COLUMN: STATIC CPSC BRANDING (DIRECTLY ON BACKGROUND, NO CARD)
            ========================================================================= */}
        <StaticCpscHeroPanel />

        {/* =========================================================================
            RIGHT COLUMN: SCROLLABLE SAVED PROJECT DASHBOARD CARDS OR EMPTY STATE
            ========================================================================= */}
        <div className="cpsc-projects-area">
          {/* Filter & Sort Bar (Always visible on Create Dashboard) */}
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
            {/* Search Input */}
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

            {/* Right Meta Controls: Select Folder, Sort, Count */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginLeft: 'auto' }}>
              {onSelectProjectFolder && (
                <button
                  type="button"
                  onClick={onSelectProjectFolder}
                  style={{
                    background: 'linear-gradient(135deg, #0F766E 0%, #0D9488 50%, #0284C7 100%)',
                    color: '#FFFFFF',
                    border: 'none',
                    padding: '6px 14px',
                    borderRadius: '9px',
                    fontSize: '12.5px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    boxShadow: '0 3px 10px rgba(13, 148, 136, 0.3)',
                    transition: 'transform 0.15s ease, box-shadow 0.15s ease',
                    whiteSpace: 'nowrap'
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateY(-1px)'; }}
                  onMouseLeave={(e) => { e.currentTarget.style.transform = 'none'; }}
                >
                  <FolderSearch size={14} />
                  <span>Select Project Folder</span>
                </button>
              )}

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
                  <option value="updated_desc">Latest Updated</option>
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

          {dashboards.length === 0 && isLoadingDashboards ? (
            /* CLEAN LOADING STATE WHILE WAITING FOR BACKEND DASHBOARDS */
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
              minHeight: '380px',
              boxSizing: 'border-box'
            }}>
              <div style={{
                width: '64px',
                height: '64px',
                borderRadius: '18px',
                background: 'rgba(6, 182, 212, 0.12)',
                color: '#06B6D4',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 4px 14px rgba(6, 182, 212, 0.18)'
              }}>
                <Loader2 size={30} className="spin" />
              </div>
              <div>
                <h3 style={{ fontSize: '20px', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 8px 0' }}>
                  Connecting to Analytics Engine...
                </h3>
                <p style={{ fontSize: '13.5px', color: 'var(--text-muted)', margin: 0, maxWidth: '420px', lineHeight: 1.55 }}>
                  Loading your saved project dashboards. Please wait a moment...
                </p>
              </div>
            </div>
          ) : dashboards.length === 0 ? (
            /* REQUIREMENT 2: CLEAN EMPTY STATE WHEN 0 PROJECTS EXIST */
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
              minHeight: '380px',
              boxSizing: 'border-box'
            }}>
              <div style={{
                width: '64px',
                height: '64px',
                borderRadius: '18px',
                background: 'rgba(13, 148, 136, 0.12)',
                color: '#0D9488',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 4px 14px rgba(13, 148, 136, 0.2)'
              }}>
                <FolderSearch size={30} />
              </div>
              <div>
                <h3 style={{ fontSize: '20px', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 8px 0' }}>
                  No Project Dashboards Yet
                </h3>
                <p style={{ fontSize: '13.5px', color: 'var(--text-muted)', margin: 0, maxWidth: '420px', lineHeight: 1.55 }}>
                  Select a project folder and Excel file to create your first dashboard.
                </p>
              </div>
              {onSelectProjectFolder && (
                <button
                  type="button"
                  onClick={onSelectProjectFolder}
                  style={{
                    background: 'linear-gradient(135deg, #0F766E 0%, #0D9488 50%, #0284C7 100%)',
                    color: '#FFFFFF',
                    border: 'none',
                    padding: '12px 26px',
                    borderRadius: '12px',
                    fontSize: '14px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    boxShadow: '0 4px 16px rgba(13, 148, 136, 0.35)',
                    marginTop: '6px'
                  }}
                >
                  <FolderSearch size={18} />
                  <span>Select Project Folder</span>
                </button>
              )}
            </div>
          ) : (
            /* Responsive Project Cards Grid (Vertical Multi-Row, No Horizontal Scroll) */
            <div className="cpsc-projects-grid">
              {sortedDashboards.length > 0 ? (
                sortedDashboards.map((dash, idx) => (
                  <ProjectCardItem
                    key={dash.id}
                    cardIndex={idx}
                    dashboard={dash}
                    isOpening={openingDashboardId === dash.id}
                    isAnyOpening={Boolean(openingDashboardId || isLoading)}
                    onOpen={onOpenDashboard}
                    isMonitoring={false}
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
                  border: '1px dashed var(--border-color)',
                  color: 'var(--text-muted)',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '12px'
                }}>
                  <Search size={28} style={{ color: 'var(--text-muted)' }} />
                  <div style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text-primary)' }}>
                    No project dashboards found
                  </div>
                  <div style={{ fontSize: '13px' }}>
                    No saved projects match your search query "{searchQuery}".
                  </div>
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    style={{
                      background: 'var(--bg-input)',
                      border: '1px solid var(--border-color)',
                      color: 'var(--primary-blue)',
                      padding: '6px 14px',
                      borderRadius: '8px',
                      fontSize: '12.5px',
                      fontWeight: 600,
                      cursor: 'pointer'
                    }}
                  >
                    Clear Search
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
