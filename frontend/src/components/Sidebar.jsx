import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  LayoutDashboard, LayoutGrid, Sun, Moon, Sparkles, FolderArchive,
  Users, ShieldCheck, User, PlusCircle, Activity,
  ChevronDown, ChevronUp, Circle, Loader2, MoreVertical, Edit3, Trash2, TrendingUp,
  Settings, Layers, Calendar, BarChart2, PieChart, Info, Wallet, RefreshCw
} from 'lucide-react';

export default function Sidebar({
  activeTab,
  setActiveTab,
  theme,
  toggleTheme,
  hasProjects,
  activeProject,
  activeDashboardId = null,
  dashboardSubPage = 'cpsc-status',
  onNavigateSubPage = null,
  currentUser,
  savedDashboards = [],
  onOpenDashboard,
  openingDashboardId = null,
  onRenameDashboard,
  onProjectInfo,
  onDeleteDashboard
}) {
  const isManagement = false;
  const isAdmin = true;
  const isUser = false;
  const isUserManager = false;
  const isProjectAdmin = true;
  const isStandardUser = false;

  const displayName = currentUser?.name || currentUser?.username || 'Administrator';
  const displayPsNo = currentUser?.ps_no || '';

  const avatarInitials = (() => {
    if (!displayName) return 'AD';
    const parts = displayName.trim().split(/\s+/);
    if (parts.length >= 2 && parts[0] && parts[1]) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return displayName.slice(0, 2).toUpperCase();
  })();

  // Submenu starts open if there are saved dashboards, or user can toggle
  const [isDashboardExpanded, setIsDashboardExpanded] = useState(true);
  const [activeMenuDashboard, setActiveMenuDashboard] = useState(null);
  const [menuPosition, setMenuPosition] = useState({ top: 0, left: 0 });
  const [appVersion, setAppVersion] = useState('');

  useEffect(() => {
    if (typeof window !== 'undefined' && window.electronAPI?.getAppVersion) {
      window.electronAPI.getAppVersion().then((v) => {
        if (v) setAppVersion(v);
      }).catch(() => {});
    }
  }, []);

  // Close context menu on outside click, escape key, or scroll
  useEffect(() => {
    if (!activeMenuDashboard) return;

    const handleClickOutside = (e) => {
      if (
        !e.target.closest('.sidebar-dashboard-context-menu') &&
        !e.target.closest('.sidebar-dash-menu-trigger')
      ) {
        setActiveMenuDashboard(null);
      }
    };

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setActiveMenuDashboard(null);
      }
    };

    const handleScrollOrResize = () => {
      setActiveMenuDashboard(null);
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [activeMenuDashboard]);

  const handleToggleMenu = (dash, buttonEl) => {
    if (activeMenuDashboard?.id === dash.id) {
      setActiveMenuDashboard(null);
      return;
    }
    const rect = buttonEl.getBoundingClientRect();
    const menuWidth = 152;
    const menuHeight = 114;

    // Position aligned with the right edge of the 3-dot button
    let left = rect.right - menuWidth;
    if (left < 10) {
      left = Math.min(rect.left, window.innerWidth - menuWidth - 10);
    }
    let top = rect.bottom + 4;
    if (top + menuHeight > window.innerHeight - 10) {
      top = Math.max(10, rect.top - menuHeight - 4);
    }

    setMenuPosition({ top, left });
    setActiveMenuDashboard(dash);
  };

  const handleNavClick = (tabKey, subPageKey = null) => {
    if (subPageKey) {
      if (onNavigateSubPage) {
        onNavigateSubPage(subPageKey);
      } else {
        setActiveTab('dashboard');
      }
    } else {
      setActiveTab(tabKey);
    }
  };

  const renderNavItem = (key, label, IconComponent, badge = null, customOnClick = null, customIsActive = null) => {
    const isActive = customIsActive !== null ? customIsActive : (activeTab === key);
    return (
      <button
        key={key}
        type="button"
        onClick={customOnClick || (() => handleNavClick(key))}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: badge !== null ? 'space-between' : 'flex-start',
          gap: '12px',
          padding: '11px 14px',
          borderRadius: '11px',
          background: isActive ? 'linear-gradient(135deg, rgba(37, 99, 235, 0.12) 0%, rgba(6, 182, 212, 0.16) 100%)' : 'transparent',
          color: isActive ? '#1565C0' : 'var(--text-secondary)',
          fontWeight: isActive ? 700 : 500,
          fontSize: '13.5px',
          textAlign: 'left',
          width: '100%',
          border: 'none',
          position: 'relative',
          cursor: 'pointer',
          transition: 'all 0.18s ease'
        }}
        onMouseEnter={(e) => {
          if (!isActive) e.currentTarget.style.background = 'rgba(6, 182, 212, 0.08)';
        }}
        onMouseLeave={(e) => {
          if (!isActive) e.currentTarget.style.background = 'transparent';
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
          {isActive && (
            <div style={{
              position: 'absolute',
              left: '0',
              top: '8px',
              bottom: '8px',
              width: '3.5px',
              borderRadius: '0 4px 4px 0',
              background: 'linear-gradient(180deg, #2563EB 0%, #06B6D4 100%)'
            }} />
          )}
          <IconComponent
            size={18}
            style={{
              color: isActive ? '#0288D1' : 'var(--text-muted)',
              flexShrink: 0
            }}
          />
          <span className="truncate">{label}</span>
        </div>
        {badge !== null && badge > 0 && (
          <span style={{
            fontSize: '11px',
            fontWeight: 800,
            background: '#EF4444',
            color: '#FFFFFF',
            padding: '2px 7px',
            borderRadius: '10px',
            boxShadow: '0 2px 6px rgba(239, 68, 68, 0.4)'
          }}>
            {badge}
          </span>
        )}
      </button>
    );
  };

  return (
    <aside className="app-sidebar" style={{
      width: 'var(--sidebar-width, 245px)',
      background: 'var(--bg-sidebar)',
      borderRight: '1px solid var(--border-color)',
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'space-between',
      padding: '24px 14px',
      height: '100vh',
      position: 'sticky',
      top: 0,
      zIndex: 50,
      flexShrink: 0,
      boxSizing: 'border-box',
      transition: 'width 0.18s ease, padding 0.18s ease'
    }}>
      {/* Top Section: Logo + Role Navigation */}
      <div style={{ overflowY: 'auto', paddingRight: '2px' }}>
        {/* Brand Logo */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '12px',
          padding: '0 8px',
          marginBottom: '28px'
        }}>
          <div style={{
            width: '40px',
            height: '40px',
            borderRadius: '12px',
            background: 'var(--gradient-primary)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#FFFFFF',
            boxShadow: 'var(--shadow-glow)'
          }}>
            <Sparkles size={20} />
          </div>
          <div>
            <h1 style={{
              fontSize: '19px',
              fontWeight: 800,
              color: 'var(--text-primary)',
              letterSpacing: '-0.5px',
              lineHeight: 1.1,
              margin: 0
            }}>
              CPSC
            </h1>
            <span style={{
              fontSize: '10px',
              fontWeight: 700,
              color: isManagement ? '#9333EA' : isAdmin ? 'var(--primary-blue)' : 'var(--accent-cyan)',
              textTransform: 'uppercase',
              letterSpacing: '0.8px'
            }}>
              {isManagement ? 'MANAGEMENT' : isAdmin ? '' : 'VIEWER PORTAL'}
            </span>
          </div>
        </div>

        {/* =================================================================
            ROLE-BASED SIDEBAR NAVIGATION
            1. MANAGEMENT: User Management, Admin Management, System Settings
            2. ADMIN: Create Dashboard, Dashboards, Monitoring Center
            3. USER: Dashboards, Monitoring Center
            ================================================================= */}
        {isManagement ? (
          <div>
            <div style={{
              fontSize: '13px',
              fontWeight: 700,
              color: 'var(--text-secondary)',
              textTransform: 'uppercase',
              letterSpacing: '0.8px',
              padding: '0 10px 8px',
              marginBottom: '2px'
            }}>
              MANAGEMENT
            </div>
            <nav style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              {renderNavItem('users', 'User Management', Users)}
              {renderNavItem('admin-management', 'Admin Management', ShieldCheck)}
              {renderNavItem('system-settings', 'System Settings', Settings)}
            </nav>
          </div>
        ) : isAdmin ? (
          <div>
            <div style={{
              fontSize: '13px',
              fontWeight: 700,
              color: 'var(--text-secondary)',
              textTransform: 'uppercase',
              letterSpacing: '0.8px',
              padding: '0 10px 8px',
              marginBottom: '2px'
            }}>
              PROJECT MANAGEMENT
            </div>
            <nav style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              {/* 1. Create Dashboard */}
              {renderNavItem('create-dashboard', 'Create Dashboard', PlusCircle)}

              {/* 2. Spooling Progress Update */}
              {renderNavItem('spooling-progress-update', 'Spooling Progress Update', TrendingUp)}

              {/* 3. Dashboard (Click to open submenu) */}
              <div>
              <button
                type="button"
                onClick={() => setIsDashboardExpanded(prev => !prev)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  width: '100%',
                  padding: '11px 14px',
                  borderRadius: '11px',
                  background: (activeTab === 'dashboard') ? 'linear-gradient(135deg, rgba(37, 99, 235, 0.12) 0%, rgba(6, 182, 212, 0.16) 100%)' : 'transparent',
                  color: (activeTab === 'dashboard') ? '#1565C0' : 'var(--text-secondary)',
                  fontWeight: (activeTab === 'dashboard') ? 700 : 500,
                  fontSize: '13.5px',
                  textAlign: 'left',
                  border: 'none',
                  cursor: 'pointer',
                  position: 'relative',
                  transition: 'all 0.18s ease'
                }}
                onMouseEnter={(e) => {
                  if (activeTab !== 'dashboard') e.currentTarget.style.background = 'rgba(6, 182, 212, 0.08)';
                }}
                onMouseLeave={(e) => {
                  if (activeTab !== 'dashboard') e.currentTarget.style.background = 'transparent';
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                  <LayoutGrid
                    size={18}
                    style={{
                      color: (activeTab === 'dashboard') ? '#0288D1' : 'var(--text-muted)',
                      flexShrink: 0
                    }}
                  />
                  <span className="truncate">Dashboard</span>
                </div>

                <div style={{
                  color: 'var(--text-muted)',
                  display: 'flex',
                  alignItems: 'center',
                  transform: isDashboardExpanded ? 'rotate(0deg)' : 'rotate(-90deg)',
                  transition: 'transform 0.22s cubic-bezier(0.22, 1, 0.36, 1)'
                }}>
                  <ChevronDown size={15} />
                </div>
              </button>

              {/* Collapsible Submenu for Saved Dashboards: Individual Box Cards */}
              <div style={{
                maxHeight: isDashboardExpanded ? '380px' : '0px',
                opacity: isDashboardExpanded ? 1 : 0,
                overflowY: isDashboardExpanded ? 'auto' : 'hidden',
                transition: 'max-height 0.24s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.2s ease',
                display: 'flex',
                flexDirection: 'column',
                gap: '3px',
                padding: '4px 4px 6px 6px',
                marginTop: isDashboardExpanded ? '4px' : '0',
                marginBottom: isDashboardExpanded ? '6px' : '0'
              }}>
                {savedDashboards && savedDashboards.length > 0 ? (
                  savedDashboards.map((dash, idx) => {
                    const isChildActive = activeTab === 'dashboard' && (activeDashboardId ? dash.id === activeDashboardId : (activeProject === dash.project_name));
                    const isOpeningThis = openingDashboardId === dash.id;
                    const isMenuOpen = activeMenuDashboard?.id === dash.id;

                    return (
                      <div
                        key={dash.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          width: '100%',
                          minHeight: '36px',
                          height: '36px',
                          borderRadius: '8px',
                          boxSizing: 'border-box',
                          padding: '0 6px 0 10px',
                          background: isChildActive
                            ? (theme === 'dark' ? 'rgba(56, 189, 248, 0.14)' : 'rgba(2, 136, 209, 0.10)')
                            : 'transparent',
                          border: 'none',
                          outline: 'none',
                          boxShadow: 'none',
                          color: isChildActive
                            ? (theme === 'dark' ? '#38BDF8' : '#0288D1')
                            : (theme === 'dark' ? '#94A3B8' : 'var(--text-secondary, #475569)'),
                          opacity: openingDashboardId && !isOpeningThis ? 0.6 : 1,
                          transition: 'all 0.18s ease',
                          position: 'relative'
                        }}
                        onMouseEnter={(e) => {
                          if (!isChildActive && !openingDashboardId && !isMenuOpen) {
                            e.currentTarget.style.background = theme === 'dark' ? 'rgba(56, 189, 248, 0.08)' : 'rgba(2, 136, 209, 0.06)';
                            e.currentTarget.style.color = theme === 'dark' ? '#38BDF8' : '#0288D1';
                          }
                        }}
                        onMouseLeave={(e) => {
                          if (!isChildActive && !isMenuOpen) {
                            e.currentTarget.style.background = 'transparent';
                            e.currentTarget.style.color = theme === 'dark' ? '#94A3B8' : 'var(--text-secondary, #475569)';
                          }
                        }}
                      >
                        {/* Clickable Dashboard Name & Status dot */}
                        <button
                          type="button"
                          disabled={Boolean(openingDashboardId)}
                          onClick={() => !openingDashboardId && onOpenDashboard && onOpenDashboard(dash)}
                          title={dash.name}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                            background: 'transparent',
                            border: 'none',
                            color: 'inherit',
                            fontWeight: isChildActive ? 700 : 500,
                            fontSize: '13px',
                            textAlign: 'left',
                            flex: 1,
                            minWidth: 0,
                            height: '100%',
                            cursor: openingDashboardId ? 'not-allowed' : 'pointer',
                            outline: 'none',
                            padding: 0
                          }}
                        >
                          {isOpeningThis ? (
                            <Loader2 size={13} className="spin" style={{ color: isChildActive ? (theme === 'dark' ? '#38BDF8' : '#0288D1') : 'var(--primary-blue)', flexShrink: 0 }} />
                          ) : (
                            <Circle
                              size={7}
                              style={{
                                color: isChildActive ? (theme === 'dark' ? '#38BDF8' : '#0288D1') : 'var(--text-muted)',
                                fill: isChildActive ? (theme === 'dark' ? '#38BDF8' : '#0288D1') : 'transparent',
                                flexShrink: 0
                              }}
                            />
                          )}
                          <span
                            style={{
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                              display: 'block',
                              width: '100%'
                            }}
                          >
                            {dash.name}
                          </span>
                        </button>

                        {/* 3-Dot Options Button: Always visible for every saved dashboard in Project Admin view */}
                        <button
                          type="button"
                          className="sidebar-dash-menu-trigger"
                          aria-label="Dashboard options"
                          title="Options"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleMenu(dash, e.currentTarget);
                          }}
                          style={{
                            width: '26px',
                            height: '26px',
                            borderRadius: '6px',
                            border: 'none',
                            background: isMenuOpen
                              ? (theme === 'dark' ? 'rgba(56, 189, 248, 0.20)' : 'rgba(2, 136, 209, 0.16)')
                              : 'transparent',
                            color: isMenuOpen
                              ? (theme === 'dark' ? '#38BDF8' : '#0288D1')
                              : (isChildActive
                                  ? (theme === 'dark' ? '#38BDF8' : '#0288D1')
                                  : (theme === 'dark' ? '#94A3B8' : '#64748B')),
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                            flexShrink: 0,
                            marginLeft: '4px',
                            transition: 'all 0.15s ease',
                            outline: 'none'
                          }}
                          onMouseEnter={(e) => {
                            if (!isMenuOpen) {
                              e.currentTarget.style.background = theme === 'dark' ? 'rgba(56, 189, 248, 0.16)' : 'rgba(2, 136, 209, 0.12)';
                              e.currentTarget.style.color = theme === 'dark' ? '#38BDF8' : '#0288D1';
                            }
                          }}
                          onMouseLeave={(e) => {
                            if (!isMenuOpen) {
                              e.currentTarget.style.background = 'transparent';
                              e.currentTarget.style.color = isChildActive
                                ? (theme === 'dark' ? '#38BDF8' : '#0288D1')
                                : (theme === 'dark' ? '#94A3B8' : '#64748B');
                            }
                          }}
                        >
                          <MoreVertical size={14} />
                        </button>
                      </div>
                    );
                  })
                ) : (
                  <div style={{
                    padding: '8px 12px',
                    fontSize: '11.5px',
                    color: 'var(--text-muted)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px'
                  }}>
                    <button
                      type="button"
                      onClick={() => setActiveTab('create-dashboard')}
                      style={{
                        background: 'transparent',
                        border: 'none',
                        color: 'var(--primary-blue)',
                        fontSize: '11.5px',
                        fontWeight: 700,
                        textAlign: 'left',
                        padding: 0,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '6px'
                      }}
                    >
                      <PlusCircle size={12} />
                      <span>Create First Dashboard</span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* 3. Monitoring Center */}
            {renderNavItem('monitoring', 'Monitoring Center', Activity)}

            {/* 4. Activity Cost Tracking */}
            {renderNavItem('activity-cost-tracking', 'Activity Cost Tracking', Wallet)}
            
          </nav>
        </div>
        ) : (
          /* =================================================================
             3. USER SIDEBAR NAVIGATION (STRICT READ ONLY)
             ================================================================= */
          <div>
            <div style={{
              fontSize: '13px',
              fontWeight: 700,
              color: 'var(--text-secondary)',
              textTransform: 'uppercase',
              letterSpacing: '0.8px',
              padding: '0 10px 8px',
              marginBottom: '2px'
            }}>
              PROJECT MANAGEMENT
            </div>
            <nav style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              {/* Spooling Progress Update */}
              {renderNavItem('spooling-progress-update', 'Spooling Progress Update', TrendingUp)}

              {/* Dashboard Submenu */}
              <div>
                <button
                  type="button"
                  onClick={() => setIsDashboardExpanded(prev => !prev)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    width: '100%',
                    padding: '11px 14px',
                    borderRadius: '11px',
                    background: (activeTab === 'dashboard') ? 'linear-gradient(135deg, rgba(37, 99, 235, 0.12) 0%, rgba(6, 182, 212, 0.16) 100%)' : 'transparent',
                    color: (activeTab === 'dashboard') ? '#1565C0' : 'var(--text-secondary)',
                    fontWeight: (activeTab === 'dashboard') ? 700 : 500,
                    fontSize: '13.5px',
                    textAlign: 'left',
                    border: 'none',
                    cursor: 'pointer',
                    position: 'relative',
                    transition: 'all 0.18s ease'
                  }}
                  onMouseEnter={(e) => {
                    if (activeTab !== 'dashboard') e.currentTarget.style.background = 'rgba(6, 182, 212, 0.08)';
                  }}
                  onMouseLeave={(e) => {
                    if (activeTab !== 'dashboard') e.currentTarget.style.background = 'transparent';
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                    <LayoutDashboard
                      size={18}
                      style={{
                        color: (activeTab === 'dashboard') ? '#0288D1' : 'var(--text-muted)',
                        flexShrink: 0
                      }}
                    />
                    <span className="truncate">Dashboard</span>
                  </div>

                  <div style={{
                    color: 'var(--text-muted)',
                    display: 'flex',
                    alignItems: 'center',
                    transform: isDashboardExpanded ? 'rotate(0deg)' : 'rotate(-90deg)',
                    transition: 'transform 0.22s cubic-bezier(0.22, 1, 0.36, 1)'
                  }}>
                    <ChevronDown size={15} />
                  </div>
                </button>

                {/* Submenu for USER: Clean text item, NO border box, NO three-dot icon */}
                <div style={{
                  maxHeight: isDashboardExpanded ? '380px' : '0px',
                  opacity: isDashboardExpanded ? 1 : 0,
                  overflowY: isDashboardExpanded ? 'auto' : 'hidden',
                  transition: 'max-height 0.24s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.2s ease',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '3px',
                  padding: '4px 6px',
                  marginTop: isDashboardExpanded ? '4px' : '0',
                  marginBottom: isDashboardExpanded ? '6px' : '0'
                }}>
                  {savedDashboards && savedDashboards.length > 0 ? (
                    savedDashboards.map((dash) => {
                      const isChildActive = activeTab === 'dashboard' && (activeDashboardId ? dash.id === activeDashboardId : (activeProject === dash.project_name));
                      const isOpeningThis = openingDashboardId === dash.id;

                      return (
                        <div
                          key={dash.id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            width: '100%',
                            minHeight: '36px',
                            height: '36px',
                            borderRadius: '8px',
                            boxSizing: 'border-box',
                            padding: '0 10px',
                            background: isChildActive
                              ? (theme === 'dark' ? 'rgba(56, 189, 248, 0.14)' : 'rgba(2, 136, 209, 0.10)')
                              : 'transparent',
                            border: 'none',
                            outline: 'none',
                            boxShadow: 'none',
                            color: isChildActive
                              ? (theme === 'dark' ? '#38BDF8' : '#0288D1')
                              : (theme === 'dark' ? '#94A3B8' : 'var(--text-secondary, #475569)'),
                            opacity: openingDashboardId && !isOpeningThis ? 0.6 : 1,
                            transition: 'all 0.18s ease',
                            position: 'relative'
                          }}
                          onMouseEnter={(e) => {
                            if (!isChildActive && !openingDashboardId) {
                              e.currentTarget.style.background = theme === 'dark' ? 'rgba(56, 189, 248, 0.08)' : 'rgba(2, 136, 209, 0.06)';
                              e.currentTarget.style.color = theme === 'dark' ? '#38BDF8' : '#0288D1';
                            }
                          }}
                          onMouseLeave={(e) => {
                            if (!isChildActive) {
                              e.currentTarget.style.background = 'transparent';
                              e.currentTarget.style.color = theme === 'dark' ? '#94A3B8' : 'var(--text-secondary, #475569)';
                            }
                          }}
                        >
                          <button
                            type="button"
                            disabled={Boolean(openingDashboardId)}
                            onClick={() => !openingDashboardId && onOpenDashboard && onOpenDashboard(dash)}
                            title={dash.name}
                            style={{
                              display: 'flex',
                              alignItems: 'center',
                              gap: '8px',
                              background: 'transparent',
                              border: 'none',
                              color: 'inherit',
                              fontWeight: isChildActive ? 700 : 500,
                              fontSize: '13px',
                              textAlign: 'left',
                              width: '100%',
                              height: '100%',
                              cursor: openingDashboardId ? 'not-allowed' : 'pointer',
                              outline: 'none',
                              padding: 0
                            }}
                          >
                            {isOpeningThis ? (
                              <Loader2 size={13} className="spin" style={{ color: isChildActive ? (theme === 'dark' ? '#38BDF8' : '#0288D1') : 'var(--primary-blue)', flexShrink: 0 }} />
                            ) : (
                              <Circle
                                size={7}
                                style={{
                                  color: isChildActive ? (theme === 'dark' ? '#38BDF8' : '#0288D1') : 'var(--text-muted)',
                                  fill: isChildActive ? (theme === 'dark' ? '#38BDF8' : '#0288D1') : 'transparent',
                                  flexShrink: 0
                                }}
                              />
                            )}
                            <span
                              style={{
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                                display: 'block',
                                width: '100%'
                              }}
                            >
                              {dash.name}
                            </span>
                          </button>
                        </div>
                      );
                    })
                  ) : (
                    <div style={{
                      padding: '8px 10px',
                      fontSize: '11.5px',
                      color: 'var(--text-muted)',
                      fontStyle: 'italic'
                    }}>
                      No published dashboards available yet.
                    </div>
                  )}
                </div>
              </div>

              {/* Monitoring Center */}
              {renderNavItem('monitoring', 'Monitoring Center', Activity)}

              {/* Activity Cost Tracking */}
              {renderNavItem('activity-cost-tracking', 'Activity Cost Tracking', Wallet)}
            </nav>
          </div>
        )}

      </div>

      {/* Bottom Area: User Profile & Theme Toggle */}
      <div style={{
        paddingTop: '14px',
        borderTop: '1px solid var(--border-color)',
        display: 'flex',
        flexDirection: 'column',
        gap: '10px'
      }}>
        {/* Current Logged In User Card */}
        <div style={{
          background: 'var(--bg-input)',
          border: '1px solid var(--border-color)',
          borderRadius: '12px',
          padding: '10px 12px',
          display: 'flex',
          alignItems: 'center',
          gap: '10px'
        }}>
          <div style={{
            width: '34px',
            height: '34px',
            borderRadius: '10px',
            background: 'linear-gradient(135deg, #1D4ED8 0%, #06B6D4 100%)',
            color: '#FFFFFF',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontWeight: 700,
            fontSize: '12.5px',
            flexShrink: 0,
            boxShadow: '0 2px 8px rgba(0, 0, 0, 0.12)'
          }}>
            {avatarInitials}
          </div>

          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{
              fontSize: '13px',
              fontWeight: 700,
              color: 'var(--text-primary)',
              lineHeight: 1.2
            }} className="truncate" title={`USERNAME: ${displayName}`}>
              {displayName}
            </div>
            <div style={{
              fontSize: '11px',
              fontWeight: 600,
              color: 'var(--text-muted)',
              fontFamily: 'var(--font-mono)',
              marginTop: '2px',
              lineHeight: 1.2
            }} className="truncate" title={`PS NO: ${displayPsNo}`}>
              PS No: {displayPsNo}
            </div>
          </div>
        </div>

        {/* Modern Theme ON/OFF Switch */}
        <div
          onClick={toggleTheme}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              toggleTheme();
            }
          }}
          aria-label={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '9px 12px',
            borderRadius: '11px',
            background: 'var(--bg-input)',
            color: 'var(--text-primary)',
            border: '1px solid var(--border-color)',
            fontSize: '12.5px',
            fontWeight: 600,
            cursor: 'pointer',
            userSelect: 'none',
            transition: 'all 0.18s ease'
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.borderColor = 'var(--primary-blue)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.borderColor = 'var(--border-color)';
          }}
        >
          {/* Left: Icon + Mode Label */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '9px' }}>
            {theme === 'dark' ? (
              <Moon size={16} style={{ color: '#818CF8', flexShrink: 0 }} />
            ) : (
              <Sun size={16} style={{ color: '#F59E0B', flexShrink: 0 }} />
            )}
            <span style={{ fontSize: '12.5px', fontWeight: 600, color: 'var(--text-primary)' }}>
              {theme === 'dark' ? 'Dark Mode' : 'Light Mode'}
            </span>
          </div>

          {/* Right: Modern ON/OFF Pill Switch */}
          <div
            style={{
              width: '44px',
              height: '24px',
              borderRadius: '9999px',
              background: theme === 'dark' ? 'var(--primary-blue)' : '#D1D5DB',
              position: 'relative',
              display: 'flex',
              alignItems: 'center',
              padding: '0 3px',
              transition: 'background-color 0.22s cubic-bezier(0.4, 0, 0.2, 1)',
              flexShrink: 0,
              boxShadow: theme === 'dark' ? '0 0 8px rgba(67, 85, 219, 0.4)' : 'none'
            }}
          >
            {/* Circular Thumb */}
            <div
              style={{
                width: '18px',
                height: '18px',
                borderRadius: '50%',
                background: '#FFFFFF',
                boxShadow: '0 2px 5px rgba(0, 0, 0, 0.25)',
                transform: theme === 'dark' ? 'translateX(20px)' : 'translateX(0px)',
                transition: 'transform 0.22s cubic-bezier(0.4, 0, 0.2, 1)'
              }}
            />
          </div>
        </div>

        {/* Application Version & Desktop Auto-Update Check Footer */}
        <div
          style={{
            paddingTop: '8px',
            marginTop: '2px',
            borderTop: '1px solid var(--border-color)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '6px',
            userSelect: 'none'
          }}
        >
          <span
            style={{
              fontSize: '10.5px',
              fontWeight: 600,
              color: 'var(--text-muted)',
              letterSpacing: '0.2px'
            }}
          >
            {appVersion ? `Desktop v${appVersion}` : 'Smart Tracking Desktop'}
          </span>
          {typeof window !== 'undefined' && window.electronAPI?.checkForUpdates && (
            <button
              type="button"
              onClick={() => window.electronAPI.checkForUpdates()}
              title="Check for application updates"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '3px 7px',
                borderRadius: '6px',
                border: '1px solid var(--border-color)',
                background: 'var(--bg-input)',
                color: theme === 'dark' ? '#38BDF8' : 'var(--primary-blue)',
                fontSize: '10.5px',
                fontWeight: 600,
                cursor: 'pointer'
              }}
            >
              <RefreshCw size={11} />
              <span>Updates</span>
            </button>
          )}
        </div>
      </div>

      {/* 3-Dot Context Menu Popup (Rendered via Portal to document.body to prevent clipping by overflow) */}
      {activeMenuDashboard && typeof document !== 'undefined' && createPortal(
        <div
          className="sidebar-dashboard-context-menu"
          style={{
            position: 'fixed',
            top: `${menuPosition.top}px`,
            left: `${menuPosition.left}px`,
            width: '152px',
            background: theme === 'dark' ? '#0F172A' : '#FFFFFF',
            border: theme === 'dark' ? '1px solid #1E293B' : '1px solid #CBD5E1',
            borderRadius: '9px',
            boxShadow: theme === 'dark'
              ? '0 12px 28px rgba(0, 0, 0, 0.75), 0 0 0 1px rgba(56, 189, 248, 0.12)'
              : '0 10px 25px -5px rgba(0, 0, 0, 0.14), 0 8px 10px -6px rgba(0, 0, 0, 0.08)',
            padding: '4px',
            zIndex: 99999,
            display: 'flex',
            flexDirection: 'column',
            gap: '2px'
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {/* Rename Option */}
          <button
            type="button"
            onClick={() => {
              const target = activeMenuDashboard;
              setActiveMenuDashboard(null);
              if (onRenameDashboard) onRenameDashboard(target);
            }}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              width: '100%',
              padding: '7px 10px',
              borderRadius: '7px',
              background: 'transparent',
              border: 'none',
              color: theme === 'dark' ? '#F1F5F9' : '#1E293B',
              fontSize: '12.5px',
              fontWeight: 600,
              cursor: 'pointer',
              textAlign: 'left',
              transition: 'background 0.12s ease'
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = theme === 'dark' ? 'rgba(56, 189, 248, 0.14)' : 'rgba(2, 136, 209, 0.08)';
              e.currentTarget.style.color = theme === 'dark' ? '#38BDF8' : '#0288D1';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'transparent';
              e.currentTarget.style.color = theme === 'dark' ? '#F1F5F9' : '#1E293B';
            }}
          >
            <Edit3 size={14} style={{ color: theme === 'dark' ? '#38BDF8' : '#0288D1' }} />
            <span>Rename</span>
          </button>

          {/* Thin divider */}
          <div style={{ height: '1px', background: theme === 'dark' ? '#1E293B' : '#F1F5F9', margin: '2px 4px' }} />

          {/* Project Info Option */}
          <button
            type="button"
            onClick={() => {
              const target = activeMenuDashboard;
              setActiveMenuDashboard(null);
              if (onProjectInfo) onProjectInfo(target);
            }}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              width: '100%',
              padding: '7px 10px',
              borderRadius: '7px',
              background: 'transparent',
              border: 'none',
              color: theme === 'dark' ? '#F1F5F9' : '#1E293B',
              fontSize: '12.5px',
              fontWeight: 600,
              cursor: 'pointer',
              textAlign: 'left',
              transition: 'background 0.12s ease'
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = theme === 'dark' ? 'rgba(56, 189, 248, 0.14)' : 'rgba(2, 136, 209, 0.08)';
              e.currentTarget.style.color = theme === 'dark' ? '#38BDF8' : '#0288D1';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'transparent';
              e.currentTarget.style.color = theme === 'dark' ? '#F1F5F9' : '#1E293B';
            }}
          >
            <Info size={14} style={{ color: theme === 'dark' ? '#38BDF8' : '#0288D1' }} />
            <span>Project Info</span>
          </button>

          {/* Thin divider */}
          <div style={{ height: '1px', background: theme === 'dark' ? '#1E293B' : '#F1F5F9', margin: '2px 4px' }} />

          {/* Delete Option */}
          <button
            type="button"
            onClick={() => {
              const target = activeMenuDashboard;
              setActiveMenuDashboard(null);
              if (onDeleteDashboard) onDeleteDashboard(target);
            }}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              width: '100%',
              padding: '7px 10px',
              borderRadius: '7px',
              background: 'transparent',
              border: 'none',
              color: '#EF4444',
              fontSize: '12.5px',
              fontWeight: 600,
              cursor: 'pointer',
              textAlign: 'left',
              transition: 'background 0.12s ease'
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = theme === 'dark' ? 'rgba(239, 68, 68, 0.16)' : 'rgba(239, 68, 68, 0.08)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'transparent';
            }}
          >
            <Trash2 size={14} style={{ color: '#EF4444' }} />
            <span>Delete</span>
          </button>
        </div>,
        document.body
      )}
    </aside>
  );
}


