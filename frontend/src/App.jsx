import React, { useState, useEffect, useCallback, useRef } from 'react';
import Sidebar from './components/Sidebar.jsx';
import HeaderHero from './components/HeaderHero.jsx';
import KpiCards from './components/KpiCards.jsx';
import FilterPanel from './components/FilterPanel.jsx';
import ChartsSection from './components/ChartsSection.jsx';
import UserManagement from './components/UserManagement.jsx';
import Toast from './components/Toast.jsx';
import SaveDashboardModal from './components/SaveDashboardModal.jsx';
import ModalBackdrop from './components/ModalBackdrop.jsx';
import ConfirmationModal from './components/ConfirmationModal.jsx';
import MonitoringCenter from './components/MonitoringCenter.jsx';
import SavedDashboards from './components/SavedDashboards.jsx';
import SpoolingProgressUpdate from './components/SpoolingProgressUpdate.jsx';
import HexagonalActivityDashboard from './components/HexagonalActivityDashboard.jsx';
import UserProductivityDashboard from './components/UserProductivityDashboard.jsx';
import CpscDashboardTable from './components/CpscDashboardTable.jsx';
import DprReportTable from './components/DprReportTable.jsx';
import ProjectActivityAnalyticsDashboard from './components/ProjectActivityAnalyticsDashboard.jsx';
import ActivityCostTracking from './components/ActivityCostTracking.jsx';
import SplashScreen from './components/SplashScreen.jsx';
import WelcomePopup from './components/WelcomePopup.jsx';
import ProjectInfoModal from './components/ProjectInfoModal.jsx';
import AutoUpdateNotice from './components/AutoUpdateNotice.jsx';
import { ArrowRight, PlusCircle, FolderArchive, Layers, Bookmark, Save, Activity, Trash2, Edit3, Image as ImageIcon, X, User, CheckCircle2, Users, Download, FileSpreadsheet, FileText, Camera, Database, Loader2, Sparkles, ShieldCheck, Clock, LayoutDashboard, PieChart, Calendar, AlertTriangle, RefreshCw } from 'lucide-react';
import { getApiBase, apiFetch, syncRuntimeApiBase } from './config/api.js';
import { exportDataToCsv, exportDashboardPdf, exportDashboardPng } from './utils/desktopExport.js';
import { extractProjectRefFromLocation, parseDeepLinkString } from './utils/deepLink.js';

function LiveClockPill({ currentUser }) {
  const [formattedTime, setFormattedTime] = useState(() => {
    const d = new Date();
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const day = String(d.getDate()).padStart(2, '0');
    const month = months[d.getMonth()];
    const year = d.getFullYear();
    let hours = d.getHours();
    const minutes = String(d.getMinutes()).padStart(2, '0');
    const seconds = String(d.getSeconds()).padStart(2, '0');
    const ampm = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12 || 12;
    const formattedHours = String(hours).padStart(2, '0');
    return `${day}-${month}-${year} • ${formattedHours}:${minutes}:${seconds} ${ampm}`;
  });

  useEffect(() => {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const updateTime = () => {
      const d = new Date();
      const day = String(d.getDate()).padStart(2, '0');
      const month = months[d.getMonth()];
      const year = d.getFullYear();
      let hours = d.getHours();
      const minutes = String(d.getMinutes()).padStart(2, '0');
      const seconds = String(d.getSeconds()).padStart(2, '0');
      const ampm = hours >= 12 ? 'PM' : 'AM';
      hours = hours % 12 || 12;
      const formattedHours = String(hours).padStart(2, '0');
      setFormattedTime(`${day}-${month}-${year} • ${formattedHours}:${minutes}:${seconds} ${ampm}`);
    };

    const intervalId = setInterval(updateTime, 1000);
    return () => clearInterval(intervalId);
  }, []);

  const userName = currentUser?.username || currentUser?.ps_no || 'User';
  const role = currentUser?.role ? ` (${currentUser.role.toUpperCase()})` : '';

  return (
    <div
      // title={`Logged in as: ${userName}`}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        background: 'var(--bg-input)',
        border: '1px solid var(--border-color)',
        padding: '6px 14px',
        borderRadius: '20px',
        boxShadow: 'var(--shadow-sm)',
        cursor: 'default',
        userSelect: 'none'
      }}
    >
      <Clock size={13} style={{ color: 'var(--primary-blue)', flexShrink: 0 }} />
      <span
        style={{
          fontSize: '12px',
          fontWeight: 600,
          color: 'var(--text-primary)',
          letterSpacing: '0.3px',
          whiteSpace: 'nowrap',
          fontVariantNumeric: 'tabular-nums'
        }}
      >
        {formattedTime}
      </span>
    </div>
  );
}

const DEFAULT_FILTERS = {
  revision_types: [],
  ag_ugs: [],
  field_markups: [],
  spoolgen_statuses: [],
  checking_statuses: [],
  ealps_statuses: [],
  issued_statuses: []
};

const DEFAULT_USER = {
  id: 1,
  username: 'Administrator',
  role: 'admin',
  status: 'active'
};

function isFileProtocol() {
  return typeof window !== 'undefined' && window.location?.protocol === 'file:';
}

function readAppRoutePath() {
  if (typeof window === 'undefined') return '/create-dashboard';
  if (isFileProtocol()) {
    const hash = window.location.hash || '';
    return hash.startsWith('#') ? hash.slice(1) || '/' : '/';
  }
  return window.location.pathname || '/';
}

function writeAppRoutePath(routePath, replace = false) {
  if (typeof window === 'undefined') return;
  const normalized = routePath.startsWith('/') ? routePath : `/${routePath}`;
  const targetUrl = isFileProtocol() ? `#${normalized}` : normalized;
  if (replace) {
    window.history.replaceState(null, '', targetUrl);
  } else {
    window.history.pushState(null, '', targetUrl);
  }
}

function getInitialTab() {
  const path = readAppRoutePath().toLowerCase();
  if (path.includes('/monitoring') || path.includes('/monitoring-center')) return 'monitoring';
  if (path.includes('/activity-cost')) return 'activity-cost-tracking';
  if (path.includes('/spooling-progress')) return 'spooling-progress-update';
  if (path.includes('/dashboard') || path.includes('/project')) return 'dashboard';
  return 'create-dashboard';
}

export default function App() {
  const [apiBase, setApiBase] = useState(() => getApiBase());
  const API_BASE = apiBase;
  // Helper to read persistently saved one-time setup profile
  const getStoredProfile = () => {
    try {
      const saved = localStorage.getItem('cpsc_user_profile');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && parsed.name && parsed.psNo) {
          return parsed;
        }
      }
    } catch (e) {
      console.error('Error reading cpsc_user_profile:', e);
    }
    return null;
  };

  // Desktop Single-User Mode: Persistent Admin session using saved profile
  const [currentUser, setCurrentUser] = useState(() => {
    const profile = getStoredProfile();
    if (profile) {
      return {
        id: 1,
        name: profile.name,
        username: profile.name,
        ps_no: profile.psNo,
        role: 'admin',
        status: 'active'
      };
    }
    try {
      const savedUser = localStorage.getItem('smart_tracking_user') || localStorage.getItem('smartspooling_user') || localStorage.getItem('diatrack_user');
      return savedUser ? JSON.parse(savedUser) : DEFAULT_USER;
    } catch {
      return DEFAULT_USER;
    }
  });

  // Startup Welcome Popup Gate: One-time setup, only opens if no profile is saved
  const [isWelcomePopupOpen, setIsWelcomePopupOpen] = useState(() => {
    return !getStoredProfile();
  });

  // Handle Save & Continue from Startup Welcome Popup (one-time setup)
  const handleWelcomeSaveAndContinue = ({ name, psNo }) => {
    const profile = { name: name.trim(), psNo: psNo.trim() };
    try {
      localStorage.setItem('cpsc_user_profile', JSON.stringify(profile));
      const userObj = JSON.stringify({
        id: 1,
        name: profile.name,
        username: profile.name,
        ps_no: profile.psNo,
        role: 'admin',
        status: 'active'
      });
      localStorage.setItem('smart_tracking_user', userObj);
      localStorage.setItem('smartspooling_user', userObj);
      sessionStorage.setItem('cpsc_session_profile', JSON.stringify(profile));
    } catch (e) {
      console.warn('Storage persistence error:', e);
    }

    setCurrentUser({
      id: 1,
      name: profile.name,
      username: profile.name,
      ps_no: profile.psNo,
      role: 'admin',
      status: 'active'
    });

    setIsWelcomePopupOpen(false);
    if (!pendingDeepLinkTarget) {
      navigateTo('create-dashboard', '/create-dashboard');
    }

    // Show temporary top-right notification: Welcome, [Entered Name] 👋
    showToast(`Welcome, ${profile.name} 👋`, 'welcome');
  };

  const [authToken, setAuthToken] = useState(() => {
    return localStorage.getItem('smart_tracking_token') || localStorage.getItem('smartspooling_token') || localStorage.getItem('diatrack_token') || 'smarttracking-desktop-token';
  });



  const isManagement = false;
  const isAdmin = true;
  const isUser = false;
  const isUserManager = false;
  const isProjectAdmin = true;
  const isStandardUser = false;

  // Navigation tab state (Desktop application defaults directly to 'create-dashboard')
  const [activeTab, setActiveTab] = useState(() => getInitialTab());

  // Determine if current active tab is Create Dashboard or Monitoring Center
  const isHeroPage = activeTab === 'create-dashboard' || activeTab === 'monitoring';

  // Theme state with localStorage persistence (Default = 'light')
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem('smart_tracking_theme') || localStorage.getItem('smartspooling_theme') || localStorage.getItem('diatrack_theme') || 'light';
    } catch {
      return 'light';
    }
  });

  // Keep html[data-theme] in sync on mount and state change
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);



  // Delete dashboard confirmation modal state (ADMIN ONLY)
  const [dashboardToDelete, setDashboardToDelete] = useState(null);
  const [isDeletingDashboard, setIsDeletingDashboard] = useState(false);

  // Multi-File & Project Metadata
  const [loadedFiles, setLoadedFiles] = useState([]);
  const [totalRecords, setTotalRecords] = useState(0);
  const [projects, setProjects] = useState([]);
  const [activeProject, setActiveProject] = useState(null);
  const [currentFolderPath, setCurrentFolderPath] = useState('');

  // Saved Dashboards State
  const [savedDashboards, setSavedDashboards] = useState([]);
  const [activeDashboardId, setActiveDashboardId] = useState(null);
  const [pendingDeepLinkTarget, setPendingDeepLinkTarget] = useState(() => extractProjectRefFromLocation());
  const resolvingDeepLinkRef = useRef(null);
  const [showSaveModal, setShowSaveModal] = useState(false);
  const [isSavingDashboard, setIsSavingDashboard] = useState(false);
  const [dashboardToRename, setDashboardToRename] = useState(null);
  const [renameInput, setRenameInput] = useState('');
  const [isRenamingDashboard, setIsRenamingDashboard] = useState(false);
  const [dashboardForImageUpdate, setDashboardForImageUpdate] = useState(null);
  const [isUpdatingCardImage, setIsUpdatingCardImage] = useState(false);
  const [openingDashboardId, setOpeningDashboardId] = useState(null);
  const [dashboardForProjectInfo, setDashboardForProjectInfo] = useState(null);
  const [projectInfoStatuses, setProjectInfoStatuses] = useState({});

  // Live Update Version Tracking & Notification Banner
  const [lastLoadedVersion, setLastLoadedVersion] = useState(null);
  const [hasLiveUpdate, setHasLiveUpdate] = useState(false);

  // Selected Project Dashboard Data
  const [dashboardData, setDashboardData] = useState(null);
  const [filterOptions, setFilterOptions] = useState(null);
  const [selectedFilters, setSelectedFilters] = useState(DEFAULT_FILTERS);
  const [manualAgScope, setManualAgScope] = useState(null);
  const [manualUgScope, setManualUgScope] = useState(null);
  const [manualTotalScope, setManualTotalScope] = useState(null);

  // Sub-Page Navigation within Active Dashboard ('cpsc-status' | 'user-productivity')
  const [dashboardSubPage, setDashboardSubPage] = useState('cpsc-status');
  const [savedProductivityFilters, setSavedProductivityFilters] = useState(null);
  const [productivityRefreshTrigger, setProductivityRefreshTrigger] = useState(0);

  // DPR Page Selected Dates State (Multi-Select Filter)
  const [dprSelectedDates, setDprSelectedDates] = useState([]);
  const [dprData, setDprData] = useState(null);
  const [isLoadingDpr, setIsLoadingDpr] = useState(false);

  // Loading & Error States
  const [isLoadingFiles, setIsLoadingFiles] = useState(false);
  const [fileLoadingProgress, setFileLoadingProgress] = useState({
    active: false,
    stage: 'Reading Workbook',
    percent: 15,
    message: 'Reading selected Excel workbook(s)...'
  });
  const [isLoadingQuery, setIsLoadingQuery] = useState(false);
  const [toast, setToast] = useState(null);
  const [headerStep, setHeaderStep] = useState('startup');
  const openFolderModalRef = useRef(null);

  // Backend Startup Synchronization State
  const [isBackendReady, setIsBackendReady] = useState(false);
  const [startupWarning, setStartupWarning] = useState(null);
  const [isRetryingBackend, setIsRetryingBackend] = useState(false);
  const [isLoadingDashboards, setIsLoadingDashboards] = useState(false);
  const skipNextDashboardFetchRef = useRef(false);

  useEffect(() => {
    let isMounted = true;

    // Synchronize runtime backend URL/port if Electron resolves dynamically or user switches server
    const applyBackendStatus = (status) => {
      if (!isMounted || !status) return;
      if (status.url) {
        syncRuntimeApiBase(status.url);
        setApiBase(getApiBase());
      }
    };

    const unsubBackendStatus = window.electronAPI?.onBackendStatus?.(applyBackendStatus);
    if (window.electronAPI?.getBackendStatus) {
      window.electronAPI.getBackendStatus().then(applyBackendStatus).catch(() => {});
    }
    const handleServerChange = (ev) => {
      if (ev?.detail?.url) {
        syncRuntimeApiBase(ev.detail.url);
        setApiBase(getApiBase());
      }
    };
    window.addEventListener('smart_tracking:server-changed', handleServerChange);

    return () => {
      isMounted = false;
      if (typeof unsubBackendStatus === 'function') unsubBackendStatus();
      window.removeEventListener('smart_tracking:server-changed', handleServerChange);
    };
  }, []);


  const showToast = (message, type = 'error') => {
    setToast({ id: Date.now(), message, type });
  };

  // Toggle Dark / Light Theme
  const toggleTheme = () => {
    const nextTheme = theme === 'light' ? 'dark' : 'light';
    setTheme(nextTheme);
    document.documentElement.setAttribute('data-theme', nextTheme);
    try {
      localStorage.setItem('smart_tracking_theme', nextTheme);
      localStorage.setItem('smartspooling_theme', nextTheme);
      localStorage.setItem('diatrack_theme', nextTheme);
    } catch (e) {
      console.error('Error persisting theme preference:', e);
    }
  };

  // Route Synchronization & Strict Guards
  const navigateTo = useCallback((tab, customPath = null) => {
    if (tab === 'monitoring') {
      setActiveTab('monitoring');
      writeAppRoutePath(customPath || '/monitoring-center');
    } else if (tab === 'activity-cost-tracking') {
      setActiveTab('activity-cost-tracking');
      writeAppRoutePath(customPath || '/activity-cost-tracking');
    } else if (tab === 'spooling-progress-update') {
      setActiveTab('spooling-progress-update');
      writeAppRoutePath(customPath || '/spooling-progress-update');
    } else if (tab === 'cpsc-status') {
      setDashboardSubPage('cpsc-status');
      setActiveTab('dashboard');
      if (!activeProject && savedDashboards.length > 0) {
        handleOpenSavedDashboard(savedDashboards[0]);
      }
    } else if (tab === 'user-productivity') {
      setDashboardSubPage('user-productivity');
      setActiveTab('dashboard');
      if (!activeProject && savedDashboards.length > 0) {
        handleOpenSavedDashboard(savedDashboards[0]);
      }
    } else if (tab === 'dpr') {
      setDashboardSubPage('project-overall');
      setActiveTab('dashboard');
      if (!activeProject && savedDashboards.length > 0) {
        handleOpenSavedDashboard(savedDashboards[0]);
      }
    } else if (tab === 'project-activity-analytics') {
      setDashboardSubPage('activity-analytics');
      setActiveTab('dashboard');
      if (!activeProject && savedDashboards.length > 0) {
        handleOpenSavedDashboard(savedDashboards[0]);
      }
    } else if (tab === 'dashboard') {
      setActiveTab('dashboard');
      const proj = activeProject || (customPath ? customPath.split('/').pop() : '');
      writeAppRoutePath(customPath || (proj ? `/project/${encodeURIComponent(proj)}` : '/dashboard'));
    } else {
      setActiveTab('create-dashboard');
      writeAppRoutePath(customPath || '/create-dashboard');
    }
  }, [activeProject, savedDashboards]);

  // Handle browser back/forward buttons & hash routes
  useEffect(() => {
    const handlePopState = () => {
      const urlTarget = extractProjectRefFromLocation();
      if (urlTarget && urlTarget.projectRef) {
        resolvingDeepLinkRef.current = null;
        setPendingDeepLinkTarget(urlTarget);
        return;
      }
      const path = readAppRoutePath().toLowerCase();
      if (path.includes('/monitoring') || path.includes('/monitoring-center')) {
        setActiveTab('monitoring');
      } else if (path.includes('/activity-cost')) {
        setActiveTab('activity-cost-tracking');
      } else if (path.includes('/spooling-progress')) {
        setActiveTab('spooling-progress-update');
      } else if (path.includes('/dashboard') || path.includes('/project')) {
        setActiveTab(activeProject ? 'dashboard' : 'create-dashboard');
      } else {
        setActiveTab('create-dashboard');
        if (!path.startsWith('/create-dashboard')) {
          writeAppRoutePath('/create-dashboard', true);
        }
      }
    };

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('hashchange', handlePopState);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('hashchange', handlePopState);
    };
  }, [activeProject]);

  // Escape key listener for modals
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        if (dashboardToDelete && !isDeletingDashboard) {
          setDashboardToDelete(null);
        } else if (dashboardToRename && !isRenamingDashboard) {
          setDashboardToRename(null);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [dashboardToDelete, isDeletingDashboard, dashboardToRename, isRenamingDashboard]);

  // Enforce initial route guard on mount
  useEffect(() => {
    if (pendingDeepLinkTarget) return;
    const path = readAppRoutePath().toLowerCase();
    if (path.includes('/monitoring') || path.includes('/monitoring-center')) {
      setActiveTab('monitoring');
      writeAppRoutePath('/monitoring-center', true);
    } else if (path.includes('/activity-cost')) {
      setActiveTab('activity-cost-tracking');
      writeAppRoutePath('/activity-cost-tracking', true);
    } else if (path.includes('/spooling-progress')) {
      setActiveTab('spooling-progress-update');
      writeAppRoutePath('/spooling-progress-update', true);
    } else if (path.includes('/dashboard') || path.includes('/project')) {
      if (activeProject) {
        setActiveTab('dashboard');
        const routeId = activeDashboardId ? activeDashboardId : encodeURIComponent(activeProject);
        writeAppRoutePath(`/project/${routeId}`, true);
      } else {
        setActiveTab('create-dashboard');
        writeAppRoutePath('/create-dashboard', true);
      }
    } else {
      setActiveTab('create-dashboard');
      writeAppRoutePath('/create-dashboard', true);
    }
  }, [activeProject, activeDashboardId, pendingDeepLinkTarget]);

  // Listen for desktop protocol deep links (`smarttracking://project/{id}`) on launch and second-instance focus
  useEffect(() => {
    const api = typeof window !== 'undefined' ? window.electronAPI : null;
    if (!api) return;

    const normalizeTarget = (payload) => {
      if (!payload) return null;
      if (typeof payload === 'string') return parseDeepLinkString(payload);
      if (payload.projectRef) {
        return {
          raw: payload.url || `smarttracking://project/${payload.projectRef}`,
          projectRef: String(payload.projectRef).trim(),
          tab: payload.tab || null
        };
      }
      if (payload.url) return parseDeepLinkString(payload.url);
      return null;
    };

    let cancelled = false;
    if (typeof api.getPendingDeepLink === 'function') {
      api.getPendingDeepLink().then((initialPayload) => {
        if (cancelled || !initialPayload) return;
        const target = normalizeTarget(initialPayload);
        if (target && target.projectRef) {
          resolvingDeepLinkRef.current = null;
          setPendingDeepLinkTarget(target);
        }
      }).catch(() => {});
    }

    let unsubscribe = null;
    if (typeof api.onOpenDeepLink === 'function') {
      unsubscribe = api.onOpenDeepLink((payload) => {
        const target = normalizeTarget(payload);
        if (target && target.projectRef) {
          resolvingDeepLinkRef.current = null;
          setPendingDeepLinkTarget(target);
        }
      });
    }

    return () => {
      cancelled = true;
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, []);

  const isTransientStartupError = useCallback((err) => {
    if (!err) return false;
    if (err.name === 'AbortError') return true;
    const msg = String(err.message || '').toLowerCase();
    return (
      msg.includes('abort') ||
      msg.includes('signal is aborted') ||
      msg.includes('timeout') ||
      msg.includes('failed to fetch') ||
      msg.includes('networkerror') ||
      msg.includes('network error') ||
      msg.includes('econnrefused') ||
      msg.includes('connection refused') ||
      msg.includes('cancelled') ||
      msg.includes('canceled')
    );
  }, []);

  // Fetch saved dashboards (ADMIN & USER) with automatic background health-check + silent retries
  const fetchSavedDashboards = useCallback(async ({ allowRetry = true } = {}) => {
    if (!authToken || !currentUser || !isBackendReady) return false;
    setIsLoadingDashboards(true);
    const maxRetryWindowMs = allowRetry ? 25000 : 0;
    const startTs = Date.now();
    let attempt = 0;

    try {
      while (true) {
        attempt++;
        try {
          if (allowRetry) {
            try {
              const healthRes = await apiFetch('/health', { timeoutMs: 2500, silent: true });
              if (!healthRes.ok) {
                const elapsedHealth = Date.now() - startTs;
                if (elapsedHealth < maxRetryWindowMs) {
                  await new Promise((r) => setTimeout(r, Math.min(1000 + attempt * 400, 2500)));
                  continue;
                }
                return false;
              }
            } catch (healthErr) {
              const elapsedHealth = Date.now() - startTs;
              if (elapsedHealth < maxRetryWindowMs) {
                await new Promise((r) => setTimeout(r, Math.min(1000 + attempt * 400, 2500)));
                continue;
              }
              if (elapsedHealth >= maxRetryWindowMs) {
                setStartupWarning({
                  code: isTransientStartupError(healthErr) ? 'API_TIMEOUT' : 'NETWORK_ERROR',
                  message: 'Unable to connect to Smart Tracking backend after startup timeout.',
                  targetUrl: getApiBase()
                });
              }
              return false;
            }
          }

          if (attempt === 1) {
            console.info('[Startup][Dashboards] Fetching saved dashboards...');
          }
          const res = await apiFetch('/dashboards', {
            timeoutMs: 8000,
            silent: allowRetry,
            headers: { 'Authorization': `Bearer ${authToken}` }
          });
          if (res.ok) {
            const json = await res.json();
            const dashes = json.dashboards || [];
            setSavedDashboards(dashes);
            setStartupWarning((prev) => (prev && prev.code !== 'DATABASE_UNAVAILABLE' ? null : prev));
            return true;
          }

          const elapsed = Date.now() - startTs;
          const isRetryableStatus = res.status >= 500 || res.status === 404 || res.status === 429;
          if (allowRetry && isRetryableStatus && elapsed < maxRetryWindowMs) {
            const delayMs = Math.min(1000 + attempt * 500, 3000);
            await new Promise((r) => setTimeout(r, delayMs));
            continue;
          }

          if (!allowRetry || elapsed >= maxRetryWindowMs) {
            console.warn(`[Dashboards] Failed to fetch dashboards: HTTP ${res.status}`);
            if (res.status >= 500 && elapsed >= maxRetryWindowMs) {
              setStartupWarning({
                code: 'API_ERROR',
                message: `Unable to load project dashboards (HTTP ${res.status}).`,
                targetUrl: getApiBase()
              });
            }
          }
          return false;
        } catch (e) {
          const elapsed = Date.now() - startTs;
          const transient = isTransientStartupError(e);
          if (allowRetry && elapsed < maxRetryWindowMs) {
            if (!transient) {
              console.warn(`[Startup][Dashboards] Retry attempt #${attempt} waiting for backend:`, e?.message || e);
            }
            const delayMs = Math.min(1000 + attempt * 500, 3000);
            await new Promise((r) => setTimeout(r, delayMs));
            continue;
          }

          if (!transient) {
            console.error('Error fetching saved dashboards:', e);
          }
          if (allowRetry && elapsed >= maxRetryWindowMs) {
            setStartupWarning({
              code: e?.name === 'AbortError' ? 'API_TIMEOUT' : 'NETWORK_ERROR',
              message: 'Backend connection timed out while loading saved dashboards.',
              targetUrl: getApiBase()
            });
          }
          return false;
        }
      }
    } finally {
      setIsLoadingDashboards(false);
    }
  }, [authToken, currentUser, isBackendReady, isTransientStartupError]);

  const handleRetryBackendConnection = useCallback(async () => {
    if (isRetryingBackend) return;
    setIsRetryingBackend(true);
    try {
      if (window.electronAPI?.retryBackend) {
        const res = await window.electronAPI.retryBackend();
        if (res?.url) {
          syncRuntimeApiBase(res.url);
          setApiBase(getApiBase());
        }
      }
      const healthRes = await apiFetch('/health', { timeoutMs: 3500 });
      if (healthRes.ok) {
        const json = await healthRes.json();
        if (json?.database_ok === false) {
          setStartupWarning({
            code: 'DATABASE_UNAVAILABLE',
            message: `Database unavailable: ${json.database_error || 'check SQLite permissions'}`,
            targetUrl: getApiBase()
          });
        } else {
          setStartupWarning(null);
          const loaded = await fetchSavedDashboards({ allowRetry: false });
          if (loaded) {
            showToast('Connected to Smart Tracking analytics engine.', 'success');
          } else {
            setStartupWarning({
              code: 'API_ERROR',
              message: 'Connected to backend, but failed to load saved dashboards. Please retry.',
              targetUrl: getApiBase()
            });
          }
        }
      } else {
        setStartupWarning({
          code: 'API_ERROR',
          message: `Server returned HTTP ${healthRes.status} on health check.`,
          targetUrl: getApiBase()
        });
      }
    } catch (err) {
      setStartupWarning({
        code: err?.name === 'AbortError' ? 'API_TIMEOUT' : 'NETWORK_ERROR',
        message: err?.name === 'AbortError'
          ? 'Connection timed out while checking FastAPI health endpoint.'
          : (err?.message || 'Unable to connect to Smart Tracking backend.'),
        targetUrl: getApiBase()
      });
    } finally {
      setIsRetryingBackend(false);
    }
  }, [isRetryingBackend, fetchSavedDashboards]);

  useEffect(() => {
    if (isBackendReady && currentUser && authToken) {
      if (skipNextDashboardFetchRef.current) {
        skipNextDashboardFetchRef.current = false;
        return;
      }
      fetchSavedDashboards();
    }
  }, [isBackendReady, currentUser, authToken, fetchSavedDashboards]);

  // Automatic background recovery if a permanent startup warning is active and backend recovers
  useEffect(() => {
    if (!startupWarning || !isBackendReady || !authToken || !currentUser) return undefined;
    let cancelled = false;
    const timer = setInterval(async () => {
      if (cancelled) return;
      try {
        const res = await apiFetch('/health', { timeoutMs: 2500, silent: true });
        if (res.ok && !cancelled) {
          const json = await res.json().catch(() => null);
          if (json && json.database_ok !== false) {
            const loaded = await fetchSavedDashboards({ allowRetry: false });
            if (loaded && !cancelled) {
              setStartupWarning(null);
            }
          }
        }
      } catch {}
    }, 4000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [startupWarning, isBackendReady, authToken, currentUser, fetchSavedDashboards]);



  // USER ONLY: Load Selected Excel Files
  const handleLoadFiles = async (
    filePaths,
    targetProject = null,
    initialFilters = null,
    folderPath = null,
    sheetName = 'Main',
    savedScope = null,
    dashboardId = null
  ) => {
    if (!filePaths || filePaths.length === 0) return;
    if (isLoadingFiles) return;
    setIsLoadingFiles(true);
    setFileLoadingProgress({
      active: true,
      stage: 'Reading Workbook',
      percent: 15,
      message: `Reading ${filePaths.length} Excel workbook(s)...`
    });
    setActiveDashboardId(dashboardId);
    setLoadedFiles([]);
    setProjects([]);
    setActiveProject(null);
    setDashboardData(null);
    setFilterOptions(null);
    setSelectedFilters(initialFilters || DEFAULT_FILTERS);
    if (!initialFilters?.productivity_filters) {
      setSavedProductivityFilters(null);
      setDashboardSubPage('cpsc-status');
    }
    if (folderPath) setCurrentFolderPath(folderPath);

    // If savedScope is provided (reopening saved dashboard), use it; otherwise start completely empty and isolated
    if (savedScope) {
      setManualAgScope(savedScope.agScope ?? null);
      setManualUgScope(savedScope.ugScope ?? null);
      setManualTotalScope(savedScope.totalScope ?? null);
    } else {
      setManualAgScope(null);
      setManualUgScope(null);
      setManualTotalScope(null);
    }

    try {
      let data = null;

      // Primary: Streaming Progressive SSE endpoint
      try {
        const streamRes = await fetch(`${API_BASE}/files/load-stream`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(authToken ? { 'Authorization': `Bearer ${authToken}` } : {})
          },
          body: JSON.stringify({ file_paths: filePaths, sheet_name: sheetName })
        });

        if (streamRes.status === 409) {
          const conflictData = await streamRes.json();
          const err = new Error(conflictData.detail || 'A dashboard has already been created for this project.');
          err.status = 409;
          err.code = conflictData.code || 'PROJECT_DASHBOARD_EXISTS';
          err.project_name = conflictData.project_name;
          err.existing_dashboard_id = conflictData.existing_dashboard_id;
          throw err;
        }

        if (streamRes.ok && streamRes.body) {
          const reader = streamRes.body.getReader();
          const decoder = new TextDecoder('utf-8');
          let buffer = '';

          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const parts = buffer.split('\n\n');
            buffer = parts.pop() || '';

            for (const part of parts) {
              const line = part.trim();
              if (line.startsWith('data: ')) {
                try {
                  const event = JSON.parse(line.slice(6));
                  if (event.stage === 'Error') {
                    throw new Error(event.error || 'Failed to process workbook.');
                  }
                  setFileLoadingProgress({
                    active: true,
                    stage: event.stage || 'Processing',
                    percent: event.percent || 50,
                    message: event.message || 'Processing workbook data...'
                  });
                  if (event.data) {
                    data = event.data;
                  }
                } catch (pe) {
                  if (pe.message && !pe.message.includes('JSON')) throw pe;
                }
              }
            }
          }
        }
      } catch (streamErr) {
        console.warn('Progressive stream loading fell back to standard load:', streamErr);
      }

      // Resilient Fallback: Direct endpoint if stream did not deliver data
      if (!data) {
        const res = await fetch(`${API_BASE}/files/load`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(authToken ? { 'Authorization': `Bearer ${authToken}` } : {})
          },
          body: JSON.stringify({ file_paths: filePaths, sheet_name: sheetName })
        });
        const json = await res.json();
        if (!res.ok) {
          if (res.status === 409) {
            const err = new Error(json.detail || 'A dashboard has already been created for this project.');
            err.status = 409;
            err.code = json.code || 'PROJECT_DASHBOARD_EXISTS';
            err.project_name = json.project_name;
            err.existing_dashboard_id = json.existing_dashboard_id;
            throw err;
          }
          throw new Error(json.detail || 'Unable to load Excel workbooks.');
        }
        data = json.data;
      }

      setLoadedFiles(data.files || []);
      setTotalRecords(data.total_records || 0);
      setProjects(data.projects || []);

      const chosenProj = targetProject || (data.projects && data.projects.length > 0 ? data.projects[0].project_name : null);
      if (chosenProj) {
        const filtersToApply = initialFilters || DEFAULT_FILTERS;
        setActiveProject(chosenProj);
        try {
          localStorage.setItem('smart_tracking_active_project', chosenProj);
          localStorage.setItem('smartspooling_active_project', chosenProj);
          localStorage.setItem('diatrack_active_project', chosenProj);
        } catch (e) {}
        setSelectedFilters(filtersToApply);
        navigateTo('dashboard', `/project/${encodeURIComponent(chosenProj)}`);

        let effectiveDashId = dashboardId;
        // If this is a newly created dashboard (dashboardId is null), auto-save to persist in saved_dashboards
        if (!effectiveDashId) {
          try {
            const saveRes = await fetch(`${API_BASE}/dashboards/save`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                ...(authToken ? { 'Authorization': `Bearer ${authToken}` } : {})
              },
              body: JSON.stringify({
                name: chosenProj,
                project_name: chosenProj,
                folder_path: currentFolderPath || folderPath || '',
                file_paths: filePaths,
                filters: filtersToApply,
                manual_total_scope: savedScope?.totalScope ?? null,
                manual_ag_scope: savedScope?.agScope ?? null,
                manual_ug_scope: savedScope?.ugScope ?? null,
                access_type: 'all'
              })
            });
            if (saveRes.ok) {
              const saveJson = await saveRes.json();
              if (saveJson.dashboard?.id) {
                effectiveDashId = saveJson.dashboard.id;
                setActiveDashboardId(effectiveDashId);
              }
            } else if (saveRes.status === 409) {
              const conflictJson = await saveRes.json();
              if (conflictJson.existing_dashboard_id) {
                effectiveDashId = conflictJson.existing_dashboard_id;
                setActiveDashboardId(effectiveDashId);
              }
            }
          } catch (saveErr) {
            console.warn('Auto-save on dashboard creation non-blocking warning:', saveErr);
          }
        } else {
          setActiveDashboardId(effectiveDashId);
        }

        await fetchSavedDashboards();
        await executeProjectQuery(
          chosenProj,
          filtersToApply,
          savedScope?.totalScope ?? null,
          savedScope?.agScope ?? null,
          savedScope?.ugScope ?? null,
          effectiveDashId
        );
        setProductivityRefreshTrigger(prev => prev + 1);
      } else {
        navigateTo('create-dashboard', '/create-dashboard');
      }
    } catch (err) {
      if (err.status !== 409 && err.code !== 'PROJECT_DASHBOARD_EXISTS') {
        showToast(err.message || 'Error processing Excel files.', 'error');
      }
      throw err;
    } finally {
      setIsLoadingFiles(false);
      setFileLoadingProgress(prev => ({ ...prev, active: false }));
    }
  };

  // USER ONLY: Save Dashboard Handler
  const handleSaveDashboard = async (name, imageUrl = null) => {
    if (!activeProject || !loadedFiles || loadedFiles.length === 0) return;
    if (isSavingDashboard) return;
    setIsSavingDashboard(true);
    try {
      const payload = {
        name,
        project_name: activeProject,
        dashboard_id: activeDashboardId,
        id: activeDashboardId,
        folder_path: currentFolderPath || '',
        file_paths: loadedFiles.map(f => f.file_path),
        filters: {
          ...selectedFilters,
          productivity_filters: {
            chart_type: 'stacked_column',
            date_type: 'monthly',
            selected_month: 'ALL',
            selected_week: 'ALL',
            selected_user: 'ALL',
            chart_settings: {
              chart_type: 'stacked_column',
              metric: 'inch_dia_sum',
              x_axis: 'Month',
              y_axis: 'InchDia',
              view_mode: 'monthly',
              all_months_selected: true,
              all_users_selected: true,
              stack_order: ['Fresh', 'Revision', 'Deleted', 'Void', 'Total'],
              chart_series: [
                { key: 'fresh', label: 'Fresh', color: '#8E44AD' },
                { key: 'revision', label: 'Revision', color: '#F39C12' },
                { key: 'deleted', label: 'Deleted', color: '#E74C3C' },
                { key: 'void', label: 'Void', color: '#1F3A93' },
                { key: 'total', label: 'Total', color: '#F1C40F' }
              ]
            },
            analytics_settings: {
              grouping: 'User Wise',
              date_source: 'Spoolgen Date',
              user_source: 'Allocated',
              iso_source: 'SheetNo',
              inchdia_source: 'InchDia',
              project_source: 'Unit-1'
            },
            ...(savedProductivityFilters || {}),
            dashboard_id: activeDashboardId,
            project_name: activeProject,
            active_sub_page: dashboardSubPage
          }
        },
        manual_total_scope: dashboardData?.effective_scope?.total_scope ?? manualTotalScope ?? null,
        manual_ag_scope: dashboardData?.effective_scope?.ag_scope ?? manualAgScope ?? null,
        manual_ug_scope: dashboardData?.effective_scope?.ug_scope ?? manualUgScope ?? null,
        scope_source: dashboardData?.effective_scope?.scope_source ?? ((manualAgScope !== null || manualUgScope !== null) ? 'MANUAL_OVERRIDE' : 'EXCEL'),
        overall_progress: dashboardData?.overall_project_progress ?? (dashboardData?.display_progress_percentage ?? null),
        image_url: imageUrl || null
      };
      const res = await fetch(`${API_BASE}/dashboards/save`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { 'Authorization': `Bearer ${authToken}` } : {})
        },
        body: JSON.stringify(payload)
      });
      const json = await res.json();
      if (!res.ok) {
        if (res.status === 409 || json.code === 'PROJECT_DASHBOARD_EXISTS') {
          showToast(json.detail || json.message || `A dashboard has already been created for: ${json.project_name || activeProject}.`, 'warning');
          return;
        }
        throw new Error(json.detail || 'Failed to save dashboard.');
      }
      if (json.dashboard?.id) {
        setActiveDashboardId(json.dashboard.id);
      }
      setShowSaveModal(false);
      showToast('Dashboard saved successfully. Available to all active users.', 'success');
      fetchSavedDashboards();
    } catch (err) {
      showToast(err.message || 'Failed to save dashboard.', 'error');
    } finally {
      setIsSavingDashboard(false);
    }
  };

  // USER ONLY: Rename Dashboard Card Handler
  const handlePromptRenameDashboard = (dash) => {
    if (!dash) return;
    setDashboardToRename(dash);
    setRenameInput(dash.name || '');
  };

  // Sidebar Context Menu: Open Existing Project Details Modal
  const handleOpenProjectInfo = async (dash) => {
    if (!dash) return;
    setDashboardForProjectInfo(dash);
    try {
      const res = await fetch(`${API_BASE}/dashboards/statuses`, {
        headers: authToken ? { 'Authorization': `Bearer ${authToken}` } : {}
      });
      if (res.ok) {
        const json = await res.json();
        if (json.statuses) {
          setProjectInfoStatuses(json.statuses);
        }
      }
    } catch (err) {
      console.warn('Unable to fetch dashboard status for Project Info modal:', err);
    }
  };

  const handleConfirmRenameDashboard = async () => {
    if (!dashboardToRename || !renameInput.trim() || isRenamingDashboard) return;
    setIsRenamingDashboard(true);
    try {
      const res = await fetch(`${API_BASE}/dashboards/${dashboardToRename.id}/rename`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { 'Authorization': `Bearer ${authToken}` } : {})
        },
        body: JSON.stringify({ name: renameInput.trim() })
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.detail || 'Failed to rename dashboard.');
      }
      setDashboardToRename(null);
      showToast('Dashboard renamed successfully.', 'success');
      await fetchSavedDashboards();
    } catch (err) {
      showToast(err.message || 'Failed to rename dashboard.', 'error');
    } finally {
      setIsRenamingDashboard(false);
    }
  };

  // USER ONLY: Update Dashboard Card Image Handler
  const handlePromptUpdateImage = (dash) => {
    if (!dash) return;
    setDashboardForImageUpdate(dash);
  };

  const handleConfirmUpdateImage = async (newImageUrl) => {
    if (!dashboardForImageUpdate || isUpdatingCardImage) return;
    setIsUpdatingCardImage(true);
    try {
      const res = await fetch(`${API_BASE}/dashboards/${dashboardForImageUpdate.id}/image`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { 'Authorization': `Bearer ${authToken}` } : {})
        },
        body: JSON.stringify({ image_url: newImageUrl })
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.detail || 'Failed to update card image.');
      }
      setDashboardForImageUpdate(null);
      showToast('Project card image updated.', 'success');
      await fetchSavedDashboards();
    } catch (err) {
      showToast(err.message || 'Failed to update image.', 'error');
    } finally {
      setIsUpdatingCardImage(false);
    }
  };

  // Open Saved Dashboard Handler (Admin & User)
  const handleOpenSavedDashboard = async (saved, options = {}) => {
    if (openingDashboardId || isLoadingFiles) {
      console.warn('Dashboard open already in progress, ignoring duplicate call');
      return;
    }
    if (!saved || !saved.id) return;
    setOpeningDashboardId(saved.id);
    try {
      // 1. Call Central Server Open Endpoint (ensures dataset is loaded in DuckDB on server)
      const res = await fetch(`${API_BASE}/dashboards/${saved.id}/open`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { 'Authorization': `Bearer ${authToken}` } : {})
        }
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.detail || 'Failed to open saved dashboard.');
      }

      const targetDash = json.dashboard || saved;
      if (!targetDash.file_paths || targetDash.file_paths.length === 0) {
        showToast('No files associated with this saved dashboard.', 'error');
        return;
      }

      // Track version timestamp for live updates notification
      const versionTime = targetDash.updated_at || targetDash.last_refreshed_at || targetDash.created_at;
      setLastLoadedVersion(versionTime);
      setHasLiveUpdate(false);

      // 2. Set manual scopes (only when explicitly manually overridden; Excel scopes resolve dynamically)
      const isDashManual = Boolean(
        targetDash.is_manual_override ||
        (targetDash.scope_source && String(targetDash.scope_source).toUpperCase() !== 'EXCEL')
      );
      const ag = isDashManual && targetDash.manual_ag_scope !== undefined && targetDash.manual_ag_scope !== null ? Number(targetDash.manual_ag_scope) : null;
      const ug = isDashManual && targetDash.manual_ug_scope !== undefined && targetDash.manual_ug_scope !== null ? Number(targetDash.manual_ug_scope) : null;
      let tot = isDashManual && targetDash.manual_total_scope !== undefined && targetDash.manual_total_scope !== null ? Number(targetDash.manual_total_scope) : null;
      if (isDashManual && tot === null && (ag !== null || ug !== null)) {
        tot = (ag || 0) + (ug || 0);
      }
      setManualAgScope(ag);
      setManualUgScope(ug);
      setManualTotalScope(tot);
      setActiveDashboardId(targetDash.id);

      // 3. Set files, total records and projects metadata
      const fileList = targetDash.file_paths.map(fp => ({
        file_name: fp.split(/[\\/]/).pop(),
        file_path: fp
      }));
      setLoadedFiles(fileList);
      setTotalRecords(json.total_records || 0);
      setProjects(json.projects || []);
      if (targetDash.folder_path) setCurrentFolderPath(targetDash.folder_path);

      // 4. Productivity filters & sub-page
      const subPageMap = {
        'cpsc': 'cpsc-status',
        'cpsc-status': 'cpsc-status',
        'productivity': 'user-productivity',
        'user-productivity': 'user-productivity',
        'dpr': 'project-overall',
        'project-overall': 'project-overall',
        'analytics': 'activity-analytics',
        'project-activity-analytics': 'activity-analytics',
        'activity-analytics': 'activity-analytics'
      };
      const normalizedReqSub = options?.requestedSubPage ? subPageMap[String(options.requestedSubPage).toLowerCase()] : null;

      if (targetDash.filters?.productivity_filters) {
        setSavedProductivityFilters(targetDash.filters.productivity_filters);
        setDashboardSubPage(normalizedReqSub || targetDash.filters.productivity_filters.active_sub_page || 'cpsc-status');
      } else {
        setSavedProductivityFilters(null);
        setDashboardSubPage(normalizedReqSub || 'cpsc-status');
      }

      const filtersToApply = targetDash.filters || DEFAULT_FILTERS;
      setSelectedFilters(filtersToApply);
      setActiveProject(targetDash.project_name);
      try {
        localStorage.setItem('smart_tracking_active_project', targetDash.project_name);
        localStorage.setItem('smartspooling_active_project', targetDash.project_name);
        localStorage.setItem('diatrack_active_project', targetDash.project_name);
      } catch (e) {}

      // 5. Navigate to Dashboard view & record recent project for Desktop Tray
      navigateTo('dashboard', `/project/${targetDash.id || encodeURIComponent(targetDash.project_name)}`);
      try {
        window.electronAPI?.addRecentProject?.({
          id: targetDash.id,
          name: targetDash.name,
          project_name: targetDash.project_name
        });
      } catch {}

      // 6. Execute live analytics query
      await executeProjectQuery(targetDash.project_name, filtersToApply, tot, ag, ug, targetDash.id);
      setProductivityRefreshTrigger(prev => prev + 1);

      showToast(`Dashboard '${targetDash.name}' opened with live calculations.`, 'success');
    } catch (e) {
      console.error('Error opening dashboard:', e);
      showToast(e.message || 'Failed to open saved dashboard.', 'error');
    } finally {
      setOpeningDashboardId(null);
    }
  };

  // Resolve and open shared project deep link automatically once backend and user session are ready
  useEffect(() => {
    if (!pendingDeepLinkTarget || !pendingDeepLinkTarget.projectRef || !isBackendReady || isWelcomePopupOpen) {
      return;
    }
    const requestKey = `${pendingDeepLinkTarget.projectRef}::${pendingDeepLinkTarget.tab || ''}`;
    if (resolvingDeepLinkRef.current === requestKey) {
      return;
    }
    resolvingDeepLinkRef.current = requestKey;

    let cancelled = false;
    const openSharedProject = async () => {
      try {
        const res = await fetch(
          `${API_BASE}/dashboards/resolve/${encodeURIComponent(pendingDeepLinkTarget.projectRef)}`,
          {
            headers: {
              ...(authToken ? { 'Authorization': `Bearer ${authToken}` } : {})
            }
          }
        );
        const json = await res.json().catch(() => ({}));
        if (cancelled) return;

        if (res.status === 403) {
          showToast(json.detail || 'Access denied: You do not have permission to open this project.', 'error');
          setPendingDeepLinkTarget(null);
          if (!activeProject) navigateTo('create-dashboard', '/create-dashboard');
          return;
        }
        if (res.status === 404) {
          showToast(json.detail || `Shared project '${pendingDeepLinkTarget.projectRef}' was not found.`, 'error');
          setPendingDeepLinkTarget(null);
          if (!activeProject) navigateTo('create-dashboard', '/create-dashboard');
          return;
        }
        if (!res.ok || !json.dashboard) {
          showToast(json.detail || 'Unable to open shared project link.', 'error');
          setPendingDeepLinkTarget(null);
          if (!activeProject) navigateTo('create-dashboard', '/create-dashboard');
          return;
        }

        const tabToOpen = pendingDeepLinkTarget.tab || null;
        setPendingDeepLinkTarget(null);
        await fetchSavedDashboards();
        await handleOpenSavedDashboard(json.dashboard, { requestedSubPage: tabToOpen });
      } catch (err) {
        if (cancelled) return;
        console.error('Deep link resolution error:', err);
        showToast('Failed to resolve shared project link.', 'error');
        setPendingDeepLinkTarget(null);
      }
    };

    openSharedProject();
    return () => {
      cancelled = true;
    };
  }, [pendingDeepLinkTarget, isBackendReady, isWelcomePopupOpen, authToken]);

  // Auto-open first saved dashboard if on a dashboard page with no active project
  useEffect(() => {
    if (!activeProject && savedDashboards && savedDashboards.length > 0 && activeTab === 'dashboard' && !openingDashboardId && !isLoadingFiles && !pendingDeepLinkTarget) {
      handleOpenSavedDashboard(savedDashboards[0]);
    }
  }, [activeProject, savedDashboards, activeTab, openingDashboardId, isLoadingFiles, pendingDeepLinkTarget]);

  // Live update version polling for active dashboard (every 30s)
  useEffect(() => {
    if (!activeDashboardId || activeTab !== 'dashboard' || !authToken) return;

    let isMounted = true;
    const checkVersion = async () => {
      try {
        const res = await fetch(`${API_BASE}/dashboards/${activeDashboardId}/version`, {
          headers: { 'Authorization': `Bearer ${authToken}` }
        });
        if (res.ok) {
          const json = await res.json();
          const serverVersion = json.updated_at || json.last_refreshed_at;
          if (serverVersion && lastLoadedVersion && serverVersion !== lastLoadedVersion) {
            if (isMounted) {
              setHasLiveUpdate(true);
            }
          }
        }
      } catch (e) {
        // network error ignored
      }
    };

    const interval = setInterval(checkVersion, 30000);
    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [activeDashboardId, activeTab, authToken, lastLoadedVersion]);

  // USER ONLY: Prompt Delete Saved Dashboard Confirmation Modal
  const handlePromptDeleteDashboard = (dashboardOrId, dashboardName = null) => {
    if (typeof dashboardOrId === 'object' && dashboardOrId !== null) {
      setDashboardToDelete(dashboardOrId);
    } else {
      const found = savedDashboards.find(d => d.id === dashboardOrId);
      setDashboardToDelete(found || { id: dashboardOrId, name: dashboardName || 'Dashboard' });
    }
  };

  // USER ONLY: Confirm & Execute Delete Saved Dashboard
  const handleConfirmDeleteDashboard = async () => {
    if (!dashboardToDelete || isDeletingDashboard) return;
    setIsDeletingDashboard(true);
    try {
      const res = await fetch(`${API_BASE}/dashboards/${dashboardToDelete.id}`, {
        method: 'DELETE',
        headers: {
          ...(authToken ? { 'Authorization': `Bearer ${authToken}` } : {})
        }
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.detail || 'Unable to delete dashboard.');
      }

      const deletedId = dashboardToDelete.id;
      setDashboardToDelete(null);
      showToast('Dashboard deleted successfully.', 'success');

      // Update saved dashboards list immediately
      await fetchSavedDashboards();

      // If the active dashboard was deleted, redirect to Monitoring Center
      if (activeDashboardId === deletedId) {
        setActiveDashboardId(null);
        setActiveProject(null);
        setDashboardData(null);
        navigateTo('monitoring', '/monitoring-center');
      }
    } catch (err) {
      showToast(err.message || 'Unable to delete dashboard.', 'error');
    } finally {
      setIsDeletingDashboard(false);
    }
  };

  // USER ONLY: Refresh Dashboard Data directly from Disk
  const handleRefreshDashboard = async (dashboardId, dashboardName) => {
    if (!dashboardId) return;
    try {
      const res = await fetch(`${API_BASE}/dashboards/${dashboardId}/refresh`, {
        method: 'POST',
        headers: {
          ...(authToken ? { 'Authorization': `Bearer ${authToken}` } : {})
        }
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.detail || 'Failed to refresh dashboard data.');
      }
      const data = json.data;
      if (data && activeDashboardId === dashboardId) {
        if (json.load_summary?.files) setLoadedFiles(json.load_summary.files);
        if (json.load_summary?.total_records !== undefined) setTotalRecords(json.load_summary.total_records);
        if (json.load_summary?.projects) setProjects(json.load_summary.projects);
        setDashboardData(data);
        if (json.dashboard?.project_name) setActiveProject(json.dashboard.project_name);
        if (data.is_manual_override || data.scope_source === 'MANUAL_OVERRIDE') {
          setManualAgScope(data.manual_ag_scope ?? null);
          setManualUgScope(data.manual_ug_scope ?? null);
          setManualTotalScope(data.manual_total_scope ?? null);
        } else {
          setManualAgScope(null);
          setManualUgScope(null);
          setManualTotalScope(null);
        }
        if (data.filter_options) setFilterOptions(data.filter_options);
        if (json.dashboard?.filters?.productivity_filters) {
          setSavedProductivityFilters(json.dashboard.filters.productivity_filters);
        }
        setProductivityRefreshTrigger(prev => prev + 1);
      }
      await fetchSavedDashboards();
      showToast('Dashboard data refreshed successfully.', 'success');
    } catch (err) {
      showToast(err.message || 'Failed to refresh dashboard data.', 'error');
      throw err;
    }
  };

  // USER / ADMIN: Save Manual AG & UG Total Scope for Project
  const handleSaveManualScope = async (agScope, ugScope) => {
    if (!activeProject) return;
    const numAg = agScope !== null && agScope !== undefined && !isNaN(Number(agScope)) ? Number(agScope) : 0;
    const numUg = ugScope !== null && ugScope !== undefined && !isNaN(Number(ugScope)) ? Number(ugScope) : 0;
    const total = numAg + numUg;

    try {
      const res = await fetch(`${API_BASE}/project/manual-scope`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { 'Authorization': `Bearer ${authToken}` } : {})
        },
        body: JSON.stringify({
          project_name: activeProject,
          manual_ag_scope: numAg,
          manual_ug_scope: numUg,
          manual_total_scope: total,
          dashboard_id: activeDashboardId,
          reset_to_excel: false
        })
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.detail || 'Failed to save Scope');
      }

      const returnedDashId = json.dashboard_id || json.data?.dashboard_id || json.dashboard?.id || activeDashboardId;
      if (returnedDashId && returnedDashId !== activeDashboardId) {
        setActiveDashboardId(returnedDashId);
      }

      setManualAgScope(numAg);
      setManualUgScope(numUg);
      setManualTotalScope(total);

      // Immediately update in-memory dashboardData state
      setDashboardData(prev => {
        if (!prev) return prev;
        return {
          ...prev,
          manual_ag_scope: numAg,
          manual_ug_scope: numUg,
          manual_total_scope: total,
          effective_scope: {
            ag_scope: numAg,
            ug_scope: numUg,
            total_scope: total,
            overall_scope: total,
            ag: numAg,
            ug: numUg,
            overall: total,
            scope_source: 'MANUAL_OVERRIDE',
            is_manual_override: true
          }
        };
      });

      showToast('Scope saved successfully.', 'success');
      // Refresh saved dashboards list so the card in Create Dashboard page and Sidebar displays the new scope
      await fetchSavedDashboards();
      // Refresh analytics query with updated manual scope
      await executeProjectQuery(activeProject, selectedFilters, total, numAg, numUg, returnedDashId || activeDashboardId);
    } catch (err) {
      showToast(err.message || 'Failed to save Scope.', 'error');
    }
  };

  // ADMIN: Reset Scope to original Excel Main-sheet Scope
  const handleResetManualScope = async () => {
    if (!activeProject) return;
    try {
      const res = await fetch(`${API_BASE}/project/manual-scope`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { 'Authorization': `Bearer ${authToken}` } : {})
        },
        body: JSON.stringify({
          project_name: activeProject,
          dashboard_id: activeDashboardId,
          reset_to_excel: true
        })
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.detail || 'Failed to reset Scope');
      }

      const returnedDashId = json.dashboard_id || json.data?.dashboard_id || json.dashboard?.id || activeDashboardId;
      if (returnedDashId && returnedDashId !== activeDashboardId) {
        setActiveDashboardId(returnedDashId);
      }

      setManualAgScope(null);
      setManualUgScope(null);
      setManualTotalScope(null);

      showToast('Scope reset to Excel values successfully.', 'success');
      await fetchSavedDashboards();
      // Re-execute query with null manual scope so it uses Excel scope
      await executeProjectQuery(activeProject, selectedFilters, null, null, null, returnedDashId || activeDashboardId);
    } catch (err) {
      showToast(err.message || 'Failed to reset Scope.', 'error');
    }
  };

  // USER ONLY: Select Project and load its analytics dashboard
  const handleSelectProject = async (projectName, savedScope = null) => {
    if (!projectName) return;
    setActiveDashboardId(null);
    setActiveProject(projectName);
    setDashboardData(null);
    setFilterOptions(null);
    setSelectedFilters(DEFAULT_FILTERS);
    navigateTo('dashboard', `/project/${encodeURIComponent(projectName)}`);

    if (savedScope) {
      setManualAgScope(savedScope.agScope ?? null);
      setManualUgScope(savedScope.ugScope ?? null);
      setManualTotalScope(savedScope.totalScope ?? null);
      await executeProjectQuery(projectName, DEFAULT_FILTERS, savedScope.totalScope ?? null, savedScope.agScope ?? null, savedScope.ugScope ?? null, null);
    } else {
      setManualAgScope(null);
      setManualUgScope(null);
      setManualTotalScope(null);
      await executeProjectQuery(projectName, DEFAULT_FILTERS, null, null, null, null);
    }
  };

  // USER ONLY: Execute Single-Source-of-Truth Project Query
  const executeProjectQuery = async (
    projName = activeProject,
    filters = selectedFilters,
    scopeOverride = undefined,
    agOverride = undefined,
    ugOverride = undefined,
    dashboardIdOverride = undefined
  ) => {
    if (!projName) return;
    setIsLoadingQuery(true);

    try {
      const isCurrentProject = projName === activeProject;
      const effectiveDashId = dashboardIdOverride !== undefined ? dashboardIdOverride : (isCurrentProject ? activeDashboardId : null);
      
      const effectiveAg = agOverride !== undefined ? agOverride : (isCurrentProject ? manualAgScope : null);
      const effectiveUg = ugOverride !== undefined ? ugOverride : (isCurrentProject ? manualUgScope : null);
      let effectiveScope = scopeOverride !== undefined ? scopeOverride : (isCurrentProject ? manualTotalScope : null);
      if (effectiveScope === null && (effectiveAg !== null || effectiveUg !== null)) {
        effectiveScope = (Number(effectiveAg) || 0) + (Number(effectiveUg) || 0);
      }

      const payload = {
        project_name: projName,
        dashboard_id: effectiveDashId,
        manual_total_scope: effectiveScope,
        manual_ag_scope: effectiveAg,
        manual_ug_scope: effectiveUg,
        revision_types: filters.revision_types && filters.revision_types.length > 0 ? filters.revision_types : null,
        ag_ugs: filters.ag_ugs && filters.ag_ugs.length > 0 ? filters.ag_ugs : null,
        field_markups: filters.field_markups && filters.field_markups.length > 0 ? filters.field_markups : null,
        spoolgen_statuses: filters.spoolgen_statuses && filters.spoolgen_statuses.length > 0 ? filters.spoolgen_statuses : null,
        checking_statuses: filters.checking_statuses && filters.checking_statuses.length > 0 ? filters.checking_statuses : null,
        ealps_statuses: filters.ealps_statuses && filters.ealps_statuses.length > 0 ? filters.ealps_statuses : null,
        issued_statuses: filters.issued_statuses && filters.issued_statuses.length > 0 ? filters.issued_statuses : null
      };

      const res = await fetch(`${API_BASE}/project/query`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { 'Authorization': `Bearer ${authToken}` } : {})
        },
        body: JSON.stringify(payload)
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.detail || 'Project analytics query failed.');
      }

      setDashboardData(json.data);
      const eff = json.data?.effective_scope || {};
      const saved = json.data?.saved_scope || {};
      const isOverride = Boolean(
        json.data?.is_manual_override ||
        eff.is_manual_override ||
        eff.scope_source === 'MANUAL_OVERRIDE' ||
        saved.scope_source === 'MANUAL_OVERRIDE'
      );

      if (isOverride) {
        const newAg = eff.ag_scope !== undefined && eff.ag_scope !== null
          ? Number(eff.ag_scope)
          : (saved.manual_ag_scope !== undefined && saved.manual_ag_scope !== null ? Number(saved.manual_ag_scope) : null);
        const newUg = eff.ug_scope !== undefined && eff.ug_scope !== null
          ? Number(eff.ug_scope)
          : (saved.manual_ug_scope !== undefined && saved.manual_ug_scope !== null ? Number(saved.manual_ug_scope) : null);
        let newTot = eff.total_scope !== undefined && eff.total_scope !== null
          ? Number(eff.total_scope)
          : (saved.manual_total_scope !== undefined && saved.manual_total_scope !== null ? Number(saved.manual_total_scope) : null);
        if (newTot === null && (newAg !== null || newUg !== null)) {
          newTot = (Number(newAg) || 0) + (Number(newUg) || 0);
        }
        setManualAgScope(newAg);
        setManualUgScope(newUg);
        setManualTotalScope(newTot);
      } else {
        setManualAgScope(null);
        setManualUgScope(null);
        setManualTotalScope(null);
      }

      if (json.data.filter_options) {
        setFilterOptions(json.data.filter_options);
      }
    } catch (err) {
      showToast(err.message || 'Failed to query project dashboard.', 'error');
    } finally {
      setIsLoadingQuery(false);
    }
  };

  const handleUpdateFilter = (key, val) => {
    setSelectedFilters(prev => ({ ...prev, [key]: val }));
  };

  const handleApplyFilters = () => {
    executeProjectQuery(activeProject, selectedFilters);
  };

  const handleResetFilters = () => {
    setSelectedFilters(DEFAULT_FILTERS);
    executeProjectQuery(activeProject, DEFAULT_FILTERS);
  };

  // Reset or restore DPR date filter state on project change
  useEffect(() => {
    try {
      const saved = activeProject ? localStorage.getItem(`dpr_selected_dates_${activeProject}`) : null;
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setDprSelectedDates(parsed);
          executeDprMultiDateQuery(parsed, activeProject);
          return;
        }
      }
    } catch (e) {}
    setDprSelectedDates([]);
    setDprData(null);
  }, [activeProject]);

  const executeDprMultiDateQuery = useCallback(async (datesArr, proj = activeProject) => {
    if (!proj || !datesArr || !Array.isArray(datesArr) || datesArr.length === 0) {
      setDprData(null);
      return;
    }

    setIsLoadingDpr(true);
    try {
      const payload = {
        project_name: proj,
        dashboard_id: activeDashboardId,
        manual_total_scope: manualTotalScope,
        manual_ag_scope: manualAgScope,
        manual_ug_scope: manualUgScope,
        revision_types: selectedFilters.revision_types && selectedFilters.revision_types.length > 0 ? selectedFilters.revision_types : null,
        ag_ugs: selectedFilters.ag_ugs && selectedFilters.ag_ugs.length > 0 ? selectedFilters.ag_ugs : null,
        field_markups: selectedFilters.field_markups && selectedFilters.field_markups.length > 0 ? selectedFilters.field_markups : null,
        spoolgen_statuses: selectedFilters.spoolgen_statuses && selectedFilters.spoolgen_statuses.length > 0 ? selectedFilters.spoolgen_statuses : null,
        checking_statuses: selectedFilters.checking_statuses && selectedFilters.checking_statuses.length > 0 ? selectedFilters.checking_statuses : null,
        ealps_statuses: selectedFilters.ealps_statuses && selectedFilters.ealps_statuses.length > 0 ? selectedFilters.ealps_statuses : null,
        issued_statuses: selectedFilters.issued_statuses && selectedFilters.issued_statuses.length > 0 ? selectedFilters.issued_statuses : null,
        dpr_dates: datesArr
      };

      const res = await fetch(`${API_BASE}/project/query`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { 'Authorization': `Bearer ${authToken}` } : {})
        },
        body: JSON.stringify(payload)
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.detail || 'DPR analytics query failed.');
      }
      setDprData(json.data);
    } catch (err) {
      showToast(err.message || 'Failed to query filtered DPR.', 'error');
    } finally {
      setIsLoadingDpr(false);
    }
  }, [activeProject, activeDashboardId, manualTotalScope, manualAgScope, manualUgScope, selectedFilters, authToken]);

  const handleDprDatesChange = (newDates) => {
    const datesArr = Array.isArray(newDates) ? newDates : [];
    setDprSelectedDates(datesArr);
    try {
      if (activeProject) {
        if (datesArr.length > 0) {
          localStorage.setItem(`dpr_selected_dates_${activeProject}`, JSON.stringify(datesArr));
        } else {
          localStorage.removeItem(`dpr_selected_dates_${activeProject}`);
        }
      }
    } catch (e) {}

    if (datesArr.length === 0) {
      setDprData(null);
    } else {
      executeDprMultiDateQuery(datesArr);
    }
  };

  const handleBackToMonitoring = () => {
    if (isAdmin) {
      if (activeDashboardId) {
        navigateTo('monitoring', '/monitoring-center');
      } else {
        navigateTo('create-dashboard', '/create-dashboard');
      }
    } else {
      navigateTo('create-dashboard', '/create-dashboard');
    }
  };

  // 1. Startup Gate: Professional Real-Time Milestones Splash Screen
  if (!isBackendReady) {
    return (
      <SplashScreen
        onComplete={(result) => {
          setApiBase(getApiBase());
          if (Array.isArray(result?.preloadedDashboards)) {
            skipNextDashboardFetchRef.current = true;
            setSavedDashboards(result.preloadedDashboards);
            setIsLoadingDashboards(false);
          } else {
            skipNextDashboardFetchRef.current = false;
            setIsLoadingDashboards(true);
          }
          if (result?.startupWarning && result.startupWarning.code !== 'DASHBOARD_LOAD_WARNING') {
            setStartupWarning(result.startupWarning);
          } else {
            setStartupWarning(null);
          }
          setIsBackendReady(true);
        }}
      />
    );
  }

  return (
    <div style={{ display: 'flex', height: '100vh', width: '100vw', overflow: 'hidden', background: 'var(--bg-page)', position: 'relative' }}>
      {/* Floating Top-Right 3-Second Toast */}
      <Toast toast={toast} onClose={() => setToast(null)} />

      {/* Desktop Auto-Update Status & Restart Prompt */}
      <AutoUpdateNotice theme={theme} />

      {/* Startup Welcome Gate Modal (One-time setup) */}
      <WelcomePopup
        isOpen={isWelcomePopupOpen}
        onContinue={handleWelcomeSaveAndContinue}
      />


      {/* 1. Left Navigation Sidebar */}
      <Sidebar
        activeTab={activeTab}
        setActiveTab={navigateTo}
        theme={theme}
        toggleTheme={toggleTheme}
        hasProjects={projects && projects.length > 0}
        activeProject={activeProject}
        activeDashboardId={activeDashboardId}
        dashboardSubPage={dashboardSubPage}
        onNavigateSubPage={(subPage) => {
          setDashboardSubPage(subPage);
          if (!activeProject && savedDashboards && savedDashboards.length > 0) {
            handleOpenSavedDashboard(savedDashboards[0]);
          } else {
            setActiveTab('dashboard');
          }
        }}
        currentUser={currentUser}
        savedDashboards={savedDashboards}
        onOpenDashboard={handleOpenSavedDashboard}
        openingDashboardId={openingDashboardId}
        onRenameDashboard={isAdmin ? handlePromptRenameDashboard : null}
        onProjectInfo={handleOpenProjectInfo}
        onDeleteDashboard={isAdmin ? handlePromptDeleteDashboard : null}
      />

      {/* 2. Top Application Fixed Navbar (Clean enterprise horizontal header permanently fixed at top) */}
      <header
        id="app-top-navbar"
        style={{
          position: 'fixed',
          top: 0,
          left: '245px',
          right: 0,
          height: '64px',
          boxSizing: 'border-box',
          borderBottom: '1px solid var(--border-sidebar)',
          background: 'var(--bg-navbar)',
          backdropFilter: 'blur(16px)',
          WebkitBackdropFilter: 'blur(16px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 28px',
          zIndex: 100,
          boxShadow: '0 2px 10px rgba(15, 80, 150, 0.05)',
          whiteSpace: 'nowrap'
        }}
      >
        {activeTab === 'dashboard' && dashboardData && activeProject ? (
          <>
            {/* Sub-Page Switcher Tabs: 1. CPSC STATUS | 2. USER PRODUCTIVITY | 3. PROJECT OVERALL DASHBOARD */}
            <div style={{
              display: 'inline-flex',
              background: 'rgba(6, 182, 212, 0.08)',
              borderRadius: '12px',
              padding: '4px',
              border: '1px solid rgba(6, 182, 212, 0.20)',
              gap: '4px'
            }}>
                <button
                  type="button"
                  onClick={() => {
                    setDashboardSubPage('cpsc-status');
                    const el = document.getElementById('main-scroll-container');
                    if (el) el.scrollTo({ top: 0, behavior: 'smooth' });
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    border: 'none',
                    borderRadius: '8px',
                    padding: '7px 16px',
                    fontSize: '12.5px',
                    fontWeight: dashboardSubPage === 'cpsc-status' ? 700 : 600,
                    cursor: 'pointer',
                    background: dashboardSubPage === 'cpsc-status' ? 'var(--gradient-primary)' : 'transparent',
                    color: dashboardSubPage === 'cpsc-status' ? '#FFFFFF' : 'var(--text-secondary)',
                    boxShadow: dashboardSubPage === 'cpsc-status' ? '0 3px 10px rgba(6, 182, 212, 0.35)' : 'none',
                    transition: 'background 220ms var(--motion-ease), color 200ms ease, box-shadow 220ms var(--motion-ease)'
                  }}
                >
                  <Activity size={14} />
                  <span>CPSC Status</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setDashboardSubPage('user-productivity');
                    setProductivityRefreshTrigger(prev => prev + 1);
                    const el = document.getElementById('main-scroll-container');
                    if (el) el.scrollTo({ top: 0, behavior: 'smooth' });
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    border: 'none',
                    borderRadius: '8px',
                    padding: '7px 16px',
                    fontSize: '12.5px',
                    fontWeight: dashboardSubPage === 'user-productivity' ? 700 : 600,
                    cursor: 'pointer',
                    background: dashboardSubPage === 'user-productivity' ? 'var(--gradient-primary)' : 'transparent',
                    color: dashboardSubPage === 'user-productivity' ? '#FFFFFF' : 'var(--text-secondary)',
                    boxShadow: dashboardSubPage === 'user-productivity' ? '0 3px 10px rgba(6, 182, 212, 0.35)' : 'none',
                    transition: 'background 220ms var(--motion-ease), color 200ms ease, box-shadow 220ms var(--motion-ease)'
                  }}
                >
                  <Users size={14} />
                  <span>User Productivity</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setDashboardSubPage('project-overall');
                    const el = document.getElementById('main-scroll-container');
                    if (el) el.scrollTo({ top: 0, behavior: 'smooth' });
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    border: 'none',
                    borderRadius: '8px',
                    padding: '7px 16px',
                    fontSize: '12.5px',
                    fontWeight: dashboardSubPage === 'project-overall' ? 700 : 600,
                    cursor: 'pointer',
                    background: dashboardSubPage === 'project-overall' ? 'var(--gradient-primary)' : 'transparent',
                    color: dashboardSubPage === 'project-overall' ? '#FFFFFF' : 'var(--text-secondary)',
                    boxShadow: dashboardSubPage === 'project-overall' ? '0 3px 10px rgba(6, 182, 212, 0.35)' : 'none',
                    transition: 'background 220ms var(--motion-ease), color 200ms ease, box-shadow 220ms var(--motion-ease)'
                  }}
                >
                  <LayoutDashboard size={14} />
                  <span>DPR</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setDashboardSubPage('activity-analytics');
                    const el = document.getElementById('main-scroll-container');
                    if (el) el.scrollTo({ top: 0, behavior: 'smooth' });
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    border: 'none',
                    borderRadius: '8px',
                    padding: '7px 16px',
                    fontSize: '12.5px',
                    fontWeight: dashboardSubPage === 'activity-analytics' ? 700 : 600,
                    cursor: 'pointer',
                    background: dashboardSubPage === 'activity-analytics' ? 'var(--gradient-primary)' : 'transparent',
                    color: dashboardSubPage === 'activity-analytics' ? '#FFFFFF' : 'var(--text-secondary)',
                    boxShadow: dashboardSubPage === 'activity-analytics' ? '0 3px 10px rgba(6, 182, 212, 0.35)' : 'none',
                    transition: 'background 220ms var(--motion-ease), color 200ms ease, box-shadow 220ms var(--motion-ease)'
                  }}
                >
                  <PieChart size={14} />
                  <span>Project Activity Analytics</span>
                </button>
              </div>

            {/* 2. Active Project, View-Only Badge, Save Dashboard Button & User Profile */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                background: 'var(--bg-input, #F8FAFC)',
                padding: '6px 14px',
                borderRadius: '10px',
                border: '1px solid var(--border-color)',
                fontSize: '15px',
                color: 'var(--text-secondary)'
              }}>
                <Layers size={14} style={{ color: 'var(--accent-cyan)', flexShrink: 0 }} />
                <span>
                  Active Project: <strong style={{ color: 'var(--text-primary)' }}>{activeProject}</strong>
                  {activeDashboardId && savedDashboards.find(d => d.id === activeDashboardId) && (
                    <span style={{ color: 'var(--text-muted)', fontSize: '11.5px', marginLeft: '4px' }}>
                      ({savedDashboards.find(d => d.id === activeDashboardId).name})
                    </span>
                  )}
                </span>
              </div>

              {!isAdmin && (
                <div style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  background: 'rgba(6, 182, 212, 0.12)',
                  border: '1px solid rgba(6, 182, 212, 0.3)',
                  color: 'var(--primary-blue)',
                  fontSize: '11px',
                  fontWeight: 800,
                  letterSpacing: '0.6px',
                  padding: '5px 11px',
                  borderRadius: '8px',
                  textTransform: 'uppercase'
                }}>
                  View Only
                </div>
              )}

              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setShowSaveModal(true)}
                  style={{
                    background: 'var(--gradient-primary)',
                    color: '#FFFFFF',
                    border: 'none',
                    padding: '7px 16px',
                    borderRadius: '10px',
                    fontSize: '12.5px',
                    fontWeight: 700,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    boxShadow: '0 3px 10px rgba(6, 182, 212, 0.32)',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease'
                  }}
                >
                  <Bookmark size={14} />
                  <span>Save Dashboard</span>
                </button>
              )}

              {currentUser && (
                <LiveClockPill currentUser={currentUser} />
              )}
            </div>
          </>
        ) : (
          <>
            {/* Left: Active Section / Context Breadcrumb */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13.5px' }}>
              <span style={{ fontWeight: 600, color: 'var(--text-muted)' }}>Smart Tracking</span>
              <span style={{ color: 'var(--border-color)' }}>/</span>
              <span style={{ fontWeight: 700, color: 'var(--text-primary)' }}>
                {activeTab === 'create-dashboard' ? 'Create Dashboard' :
                 activeTab === 'monitoring' ? 'Monitoring Center' :
                 activeTab === 'activity-cost-tracking' ? 'Activity Cost Tracking' :
                 activeTab === 'spooling-progress-update' ? 'Spooling Progress Update' :
                 activeTab === 'users' ? 'User Management' :
                 activeTab === 'admin-management' ? 'Admin Management' :
                 activeTab === 'system-settings' ? 'System Settings' :
                 activeTab === 'available-dashboards' ? 'Dashboards' : 'Dashboard'}
              </span>
            </div>

            {/* Right: Active Project & User Profile Display */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>

              {activeProject && (
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  background: 'var(--bg-input, #F8FAFC)',
                  padding: '6px 12px',
                  borderRadius: '10px',
                  border: '1px solid var(--border-color)',
                  fontSize: '12px',
                  color: 'var(--text-secondary)'
                }}>
                  <Layers size={13} style={{ color: 'var(--primary-blue)' }} />
                  <span>Project: <strong style={{ color: 'var(--text-primary)' }}>{activeProject}</strong></span>
                </div>
              )}
              {currentUser && (
                <LiveClockPill currentUser={currentUser} />
              )}
            </div>
          </>
        )}
      </header>

      {/* 3. Main Content Area (Dedicated vertical scroll container with 64px navbar offset) */}
      <div
        id="main-scroll-container"
        style={{
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
          minWidth: 0,
          height: '100vh',
          overflowY: 'auto',
          overflowX: 'hidden',
          paddingTop: '64px',
          boxSizing: 'border-box',
          position: 'relative'
        }}
      >
        {/* Fixed Continuous Page Background Layer */}
        <div className={`global-engineering-bg ${isHeroPage ? 'has-cpsc-split-bg' : ''}`} aria-hidden="true">
          <svg className="global-engineering-svg" viewBox="0 0 1000 1000" fill="none" preserveAspectRatio="none">
            <defs>
              {/* Continuous Non-White Flow Gradient across full page width */}
              {/* Deep Teal (#006B66) -> Teal (#078982) -> Aqua (#51C9C1) -> Very Light Mint (#DDF7F3) -> Soft Mint Background (#EEF9F8) */}
              <linearGradient id="cpscContinuousFlowGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="var(--cpsc-bg-left)" />
                <stop offset="28%" stopColor="var(--cpsc-bg-left)" />
                <stop offset="34%" stopColor="var(--cpsc-bg-teal)" />
                <stop offset="42%" stopColor="var(--cpsc-bg-aqua)" />
                <stop offset="52%" stopColor="var(--cpsc-bg-mint-light)" />
                <stop offset="65%" stopColor="var(--cpsc-bg-right)" />
                <stop offset="100%" stopColor="var(--cpsc-bg-right)" />
              </linearGradient>

              {/* Soft Ambient Radiance for Right Canvas on other pages */}
              <radialGradient id="globalTealGlow1" cx="15%" cy="15%" r="50%">
                <stop offset="0%" stopColor="var(--bg-glow-teal)" stopOpacity="1" />
                <stop offset="100%" stopColor="var(--bg-glow-teal)" stopOpacity="0" />
              </radialGradient>
              <radialGradient id="globalAquaGlow2" cx="85%" cy="85%" r="55%">
                <stop offset="0%" stopColor="var(--bg-glow-aqua)" stopOpacity="1" />
                <stop offset="100%" stopColor="var(--bg-glow-aqua)" stopOpacity="0" />
              </radialGradient>
            </defs>

            {isHeroPage ? (
              /* =================================================================
                 CREATE DASHBOARD & MONITORING CENTER: CONTINUOUS DUAL-TONE CANVAS
                 Zero white washout, seamless gradient from Deep Teal to Soft Mint
                 ================================================================= */
              <g>
                {/* 1. Full Canvas Continuous Non-White Horizontal Flow */}
                <rect width="1000" height="1000" fill="url(#cpscContinuousFlowGrad)" />

                {/* 2. Soft Organic S-Curve Left Accent for Depth */}
                <path
                  d="M 0,0 L 310,0 C 365,280 275,650 330,1000 L 0,1000 Z"
                  fill="var(--cpsc-bg-left)"
                  opacity="0.30"
                />

                {/* 3. Concentric Technical Orbital Circles directly in Dark Teal area */}
                <circle cx="160" cy="220" r="110" stroke="rgba(6, 182, 212, 0.30)" strokeWidth="1.5" />
                <circle cx="160" cy="220" r="180" stroke="rgba(56, 189, 248, 0.22)" strokeWidth="1.2" strokeDasharray="6 6" />
                <circle cx="160" cy="220" r="260" stroke="rgba(6, 182, 212, 0.14)" strokeWidth="1" />
                <circle cx="160" cy="220" r="340" stroke="rgba(37, 99, 235, 0.10)" strokeWidth="1" strokeDasharray="10 10" />

                {/* 4. Engineering Wave Lines / Pipe Flow Streamlines across background */}
                <path
                  d="M 0,380 C 150,260 260,420 380,310 C 480,220 620,380 1000,260"
                  stroke="rgba(6, 182, 212, 0.26)"
                  strokeWidth="2.5"
                  fill="none"
                  strokeLinecap="round"
                />
                <path
                  d="M 0,420 C 160,300 270,460 390,350 C 490,260 630,420 1000,300"
                  stroke="rgba(56, 189, 248, 0.20)"
                  strokeWidth="1.5"
                  fill="none"
                  strokeLinecap="round"
                />
                <path
                  d="M 0,680 C 140,580 250,720 370,620 C 500,510 680,690 1000,560"
                  stroke="rgba(37, 99, 235, 0.18)"
                  strokeWidth="1.5"
                  fill="none"
                  strokeLinecap="round"
                />

                {/* Subtle Technical Grid Lines in background */}
                <line x1="80" y1="0" x2="80" y2="1000" stroke="rgba(255, 255, 255, 0.035)" strokeWidth="1" />
                <line x1="160" y1="0" x2="160" y2="1000" stroke="rgba(255, 255, 255, 0.035)" strokeWidth="1" />
                <line x1="240" y1="0" x2="240" y2="1000" stroke="rgba(255, 255, 255, 0.035)" strokeWidth="1" />
              </g>
            ) : (
              /* =================================================================
                 OTHER PAGES: UNIFIED SUBTLE TEAL/MINT ENGINEERING BACKGROUND
                 Full-width clean workspace for tables, forms, and charts
                 ================================================================= */
              <g>
                <rect width="1000" height="1000" fill="var(--bg-page)" />
                <rect width="1000" height="1000" fill="url(#globalAquaGlow2)" />
                <rect width="1000" height="1000" fill="url(#globalTealGlow1)" />

                {/* Subtle Concentric Rings */}
                <circle cx="160" cy="180" r="140" stroke="var(--bg-line-accent)" strokeWidth="1.5" />
                <circle cx="160" cy="180" r="230" stroke="var(--bg-line-accent)" strokeWidth="1.2" strokeDasharray="8 8" opacity="0.75" />
                <circle cx="160" cy="180" r="330" stroke="var(--bg-line-subtle)" strokeWidth="1" opacity="0.5" />

                <circle cx="850" cy="750" r="180" stroke="var(--bg-line-accent)" strokeWidth="1.5" />
                <circle cx="850" cy="750" r="280" stroke="var(--bg-line-accent)" strokeWidth="1.2" strokeDasharray="10 10" opacity="0.65" />

                {/* Piping Wave Curves */}
                <path d="M-20 480 C200 360, 420 620, 680 440 C850 320, 950 520, 1040 380" stroke="var(--bg-curve-teal)" strokeWidth="2.2" strokeLinecap="round" opacity="0.85" />
                <path d="M-10 520 C220 400, 440 660, 700 480 C870 360, 970 560, 1050 420" stroke="var(--bg-curve-cyan)" strokeWidth="1.5" strokeLinecap="round" opacity="0.65" />

                {/* Grid Lines */}
                <line x1="120" y1="0" x2="120" y2="1000" stroke="var(--bg-grid-line)" strokeWidth="1" />
                <line x1="380" y1="0" x2="380" y2="1000" stroke="var(--bg-grid-line)" strokeWidth="1" />
                <line x1="640" y1="0" x2="640" y2="1000" stroke="var(--bg-grid-line)" strokeWidth="1" />
                <line x1="880" y1="0" x2="880" y2="1000" stroke="var(--bg-grid-line)" strokeWidth="1" />
              </g>
            )}
          </svg>
        </div>

        <main style={{
          maxWidth: isHeroPage ? '100%' : '1560px',
          width: '100%',
          margin: '0 auto',
          padding: isHeroPage ? '20px 24px 24px 24px' : '28px 32px',
          position: 'relative',
          zIndex: 1
        }}>
          {startupWarning && (
            <div
              role="alert"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '14px',
                flexWrap: 'wrap',
                padding: '12px 16px',
                marginBottom: '18px',
                borderRadius: '12px',
                background: 'rgba(239, 68, 68, 0.12)',
                border: '1px solid rgba(239, 68, 68, 0.35)',
                color: theme === 'dark' ? '#FECACA' : '#991B1B',
                boxShadow: '0 4px 12px rgba(0, 0, 0, 0.08)'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                <AlertTriangle size={18} style={{ color: '#EF4444', flexShrink: 0 }} />
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                  <span style={{ fontSize: '13px', fontWeight: 700 }}>
                    Backend Connection Warning {startupWarning.code ? `(${startupWarning.code})` : ''}
                  </span>
                  <span style={{ fontSize: '12px', opacity: 0.9 }}>
                    {startupWarning.message} {startupWarning.targetUrl ? `• Target: ${startupWarning.targetUrl}` : ''}
                  </span>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <button
                  type="button"
                  disabled={isRetryingBackend}
                  onClick={handleRetryBackendConnection}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '6px 12px',
                    borderRadius: '8px',
                    border: 'none',
                    background: '#DC2626',
                    color: '#FFFFFF',
                    fontSize: '12px',
                    fontWeight: 700,
                    cursor: isRetryingBackend ? 'wait' : 'pointer'
                  }}
                >
                  <RefreshCw size={13} />
                  {isRetryingBackend ? 'Retrying...' : 'Retry Connection'}
                </button>
                <button
                  type="button"
                  aria-label="Dismiss warning"
                  onClick={() => setStartupWarning(null)}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: 'inherit',
                    cursor: 'pointer',
                    padding: '4px',
                    display: 'flex',
                    alignItems: 'center'
                  }}
                >
                  <X size={16} />
                </button>
              </div>
            </div>
          )}
          
          {/* =========================================================================
              MANAGEMENT EXPERIENCE (USER MANAGEMENT, ADMIN MANAGEMENT, SYSTEM SETTINGS)
              ========================================================================= */}
          {isManagement && (
            <div className="fade-in">
              <UserManagement
                currentUser={currentUser}
                token={authToken}
                activeTab={activeTab}
                setActiveTab={setActiveTab}
              />
            </div>
          )}

          {/* =========================================================================
              ADMIN VIEW 1: CREATE DASHBOARD
              ========================================================================= */}
          {isAdmin && activeTab === 'create-dashboard' && (
            <div className="ui-page-enter">
              <HeaderHero
                loadedFiles={loadedFiles}
                totalRecords={totalRecords}
                onLoadFiles={handleLoadFiles}
                onOpenDashboard={handleOpenSavedDashboard}
                isLoading={isLoadingFiles}
                activeProject={null}
                onBackToProjects={handleBackToMonitoring}
                token={authToken}
                hasSavedProjects={savedDashboards && savedDashboards.length > 0}
                onRegisterFolderModal={(fn) => { openFolderModalRef.current = fn; }}
                onStepChange={setHeaderStep}
                isAdmin={true}
                onRestrictedAction={() => {}}
              />

              {/* Saved Project Cards section on Create Dashboard page (Always active on startup, showing static CPSC hero) */}
              {headerStep === 'startup' && (
                <div>
                  <SavedDashboards
                    dashboards={savedDashboards || []}
                    onOpenDashboard={handleOpenSavedDashboard}
                    onDeleteDashboard={handlePromptDeleteDashboard}
                    onRenameDashboard={handlePromptRenameDashboard}
                    onUpdateImage={handlePromptUpdateImage}
                    isLoading={isLoadingFiles}
                    isLoadingDashboards={isLoadingDashboards}
                    openingDashboardId={openingDashboardId}
                    currentUser={currentUser}
                    onSelectProjectFolder={() => {
                      openFolderModalRef.current?.();
                    }}
                  />
                </div>
              )}
            </div>
          )}

          {/* =========================================================================
              MONITORING CENTER (ADMIN & USER)
              ========================================================================= */}
          {(isAdmin || isUser) && activeTab === 'monitoring' && (
            <div className="ui-page-enter">
              <MonitoringCenter
                dashboards={savedDashboards}
                onOpenDashboard={handleOpenSavedDashboard}
                onRefreshDashboard={isAdmin ? handleRefreshDashboard : null}
                onDeleteDashboard={isAdmin ? handlePromptDeleteDashboard : null}
                onRenameDashboard={isAdmin ? handlePromptRenameDashboard : null}
                onUpdateImage={isAdmin ? handlePromptUpdateImage : null}
                onNavigateToCreate={isAdmin ? () => navigateTo('create-dashboard', '/create-dashboard') : null}
                authToken={authToken}
                apiBase={API_BASE}
                openingDashboardId={openingDashboardId}
                currentUser={currentUser}
              />
            </div>
          )}

          {/* =========================================================================
              CONSOLIDATED VIEW: SPOOLING PROGRESS UPDATE (MULTI-PROJECT VIEW)
              ========================================================================= */}
          {activeTab === 'spooling-progress-update' && (
            <div className="ui-page-enter">
              <SpoolingProgressUpdate
                dashboards={savedDashboards || []}
                onOpenDashboard={handleOpenSavedDashboard}
                authToken={authToken}
                apiBase={API_BASE}
                currentUser={currentUser}
                theme={theme}
                onRemarkSaved={fetchSavedDashboards}
              />
            </div>
          )}

          {/* =========================================================================
              INDEPENDENT MODULE: ACTIVITY COST TRACKING
              ========================================================================= */}
          {activeTab === 'activity-cost-tracking' && (
            <div className="ui-page-enter">
              <ActivityCostTracking
                dashboards={savedDashboards || []}
                activeProject={activeProject}
                authToken={authToken}
                theme={theme}
              />
            </div>
          )}

          {/* =========================================================================
              ADMIN: SAVED DASHBOARDS FALLBACK (When dashboard tab selected with no open project)
              ========================================================================= */}
          {isAdmin && activeTab === 'dashboard' && (!dashboardData || !activeProject) && (
            <div className="ui-page-enter">
              <SavedDashboards
                dashboards={savedDashboards || []}
                onOpenDashboard={handleOpenSavedDashboard}
                onDeleteDashboard={handlePromptDeleteDashboard}
                onRenameDashboard={handlePromptRenameDashboard}
                onUpdateImage={handlePromptUpdateImage}
                isLoading={isLoadingFiles}
                isLoadingDashboards={isLoadingDashboards}
                openingDashboardId={openingDashboardId}
                currentUser={currentUser}
                onSelectProjectFolder={() => {
                  openFolderModalRef.current?.();
                }}
              />
            </div>
          )}

          {/* =========================================================================
              STANDARD USER EXPERIENCE: AVAILABLE DASHBOARDS VIEW (STRICT VIEW ONLY)
              ========================================================================= */}
          {isUser && (activeTab === 'available-dashboards' || (activeTab === 'dashboard' && (!dashboardData || !activeProject))) && (
            <div className="fade-in">
              <SavedDashboards
                dashboards={savedDashboards}
                onOpenDashboard={handleOpenSavedDashboard}
                isLoading={isLoadingFiles}
                isLoadingDashboards={isLoadingDashboards}
                openingDashboardId={openingDashboardId}
                currentUser={currentUser}
                isUser={true}
                title="Available Dashboards"
              />
            </div>
          )}

          {/* =========================================================================
              SHARED VIEW: ACTIVE PROJECT DASHBOARD (ADMIN & USER)
              ========================================================================= */}
          {activeTab === 'dashboard' && dashboardData && activeProject && (
            <div key={activeDashboardId || activeProject} className="ui-page-enter" style={{ position: 'relative' }}>
              {(Boolean(openingDashboardId) || isLoadingQuery || isLoadingDpr) && (
                <div
                  className="ui-loading-overlay"
                  style={{
                    position: 'fixed',
                    bottom: '22px',
                    right: '24px',
                    zIndex: 1200,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '9px',
                    padding: '9px 16px',
                    borderRadius: '12px',
                    background: 'var(--bg-card)',
                    border: '1px solid rgba(6, 182, 212, 0.35)',
                    boxShadow: '0 10px 26px rgba(15, 23, 42, 0.16)',
                    fontSize: '12.5px',
                    fontWeight: 700,
                    color: 'var(--primary-blue)',
                    pointerEvents: 'none'
                  }}
                >
                  <Loader2 size={15} className="spin" />
                  <span>
                    {openingDashboardId
                      ? 'Switching project dashboard...'
                      : isLoadingDpr
                        ? 'Updating DPR report...'
                        : 'Refreshing analytics...'}
                  </span>
                </div>
              )}
              {/* Live Update Notification Banner */}
              {hasLiveUpdate && (
                <div style={{
                  background: 'linear-gradient(90deg, rgba(59, 130, 246, 0.12) 0%, rgba(99, 102, 241, 0.12) 100%)',
                  border: '1px solid rgba(59, 130, 246, 0.35)',
                  borderRadius: '12px',
                  padding: '12px 18px',
                  marginBottom: '20px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px',
                  boxShadow: '0 4px 14px rgba(59, 130, 246, 0.08)'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <Sparkles size={17} style={{ color: '#2563EB', flexShrink: 0 }} />
                    <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--text-primary)' }}>
                      Updated project data is available from administrator.
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <button
                      type="button"
                      onClick={() => {
                        setHasLiveUpdate(false);
                        handleOpenSavedDashboard({ id: activeDashboardId });
                      }}
                      style={{
                        background: 'linear-gradient(135deg, #2563EB 0%, #4F46E5 100%)',
                        color: '#FFFFFF',
                        border: 'none',
                        borderRadius: '8px',
                        padding: '6px 14px',
                        fontSize: '12px',
                        fontWeight: 700,
                        cursor: 'pointer',
                        boxShadow: '0 2px 8px rgba(37, 99, 235, 0.35)'
                      }}
                    >
                      Reload Dashboard
                    </button>
                    <button
                      type="button"
                      onClick={() => setHasLiveUpdate(false)}
                      style={{
                        background: 'transparent',
                        border: 'none',
                        color: 'var(--text-muted)',
                        cursor: 'pointer',
                        padding: '4px',
                        display: 'flex',
                        alignItems: 'center'
                      }}
                      title="Dismiss"
                    >
                      <X size={15} />
                    </button>
                  </div>
                </div>
              )}

              {/* SUBPAGE 1: CPSC STATUS DASHBOARD */}
              {(() => {
                const exScope = dashboardData?.excel_scope || {};
                const effScope = dashboardData?.effective_scope || {};
                const savedScope = dashboardData?.saved_scope || {};
                const isOverride = Boolean(
                  dashboardData?.is_manual_override || 
                  effScope.is_manual_override || 
                  effScope.scope_source === 'MANUAL_OVERRIDE' ||
                  savedScope.scope_source === 'MANUAL_OVERRIDE'
                );
                const effAg = effScope.ag_scope ?? (savedScope.manual_ag_scope ?? exScope.excel_ag_scope ?? null);
                const effUg = effScope.ug_scope ?? (savedScope.manual_ug_scope ?? exScope.excel_ug_scope ?? null);
                let effTot = effScope.total_scope ?? (savedScope.manual_total_scope ?? exScope.excel_total_scope ?? null);
                if (effTot === null && (effAg !== null || effUg !== null)) {
                  effTot = (Number(effAg) || 0) + (Number(effUg) || 0);
                }
                const exAg = exScope.excel_ag_scope ?? null;
                const exUg = exScope.excel_ug_scope ?? null;
                let exTot = exScope.excel_total_scope ?? null;
                if (exTot === null && (exAg !== null || exUg !== null)) {
                  exTot = (Number(exAg) || 0) + (Number(exUg) || 0);
                }

                // Ownership check: Only creator Admin can edit scope
                const activeDashboard = savedDashboards.find(d => d.id === activeDashboardId);
                const isDashboardOwner = !activeDashboard || (!activeDashboard.owner_admin_id && !activeDashboard.created_by_admin_id)
                  ? (activeDashboard?.created_by ? activeDashboard.created_by.toLowerCase() === currentUser?.username?.toLowerCase() : true)
                  : ((activeDashboard.owner_admin_id || activeDashboard.created_by_admin_id) === currentUser?.id || activeDashboard.created_by?.toLowerCase() === currentUser?.username?.toLowerCase());
                const canEditScope = isAdmin && isDashboardOwner;

                return (
                  <>
                    <div className={`ui-subpage-panel ${dashboardSubPage === 'cpsc-status' ? 'is-active' : ''}`}>
                      <div>
                        {/* 1. Global Scope & Dimension Filters */}
                        <FilterPanel
                          filterOptions={filterOptions}
                          selectedFilters={selectedFilters}
                          onUpdateFilters={handleUpdateFilter}
                          onApplyFilters={handleApplyFilters}
                          onResetFilters={handleResetFilters}
                          isLoading={isLoadingQuery}
                        />

                        {/* 2. CPSC STATUS Dashboard Table */}
                        <KpiCards
                          totalScope={dashboardData.total_scope}
                          activities={dashboardData.activities}
                          projectName={activeProject}
                          manualAgScope={isOverride ? effAg : null}
                          manualUgScope={isOverride ? effUg : null}
                          manualTotalScope={isOverride ? effTot : null}
                          excelAgScope={exAg}
                          excelUgScope={exUg}
                          excelTotalScope={exTot}
                          effectiveAgScope={effAg}
                          effectiveUgScope={effUg}
                          effectiveTotalScope={effTot}
                          isManualOverride={isOverride}
                          onSaveManualScope={handleSaveManualScope}
                          onResetManualScope={handleResetManualScope}
                          isAdmin={canEditScope}
                          theme={theme}
                        />
                      </div>
                    </div>

                    {/* SUBPAGE 2: USER PRODUCTIVITY ANALYTICS DASHBOARD */}
                    <div className={`ui-subpage-panel ${dashboardSubPage === 'user-productivity' ? 'is-active' : ''}`}>
                      <div>
                        <UserProductivityDashboard
                          projectName={activeProject}
                          dashboardId={activeDashboardId}
                          authToken={authToken}
                          apiBase={API_BASE}
                          savedFilters={savedProductivityFilters}
                          onSaveFilters={setSavedProductivityFilters}
                          refreshTrigger={productivityRefreshTrigger}
                          isVisible={dashboardSubPage === 'user-productivity'}
                          theme={theme}
                          showToast={showToast}
                          onNavigateBack={() => {
                            setDashboardSubPage('cpsc-status');
                            const el = document.getElementById('main-scroll-container');
                            if (el) el.scrollTo({ top: 0, behavior: 'smooth' });
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                        />
                      </div>
                    </div>

                    {/* SUBPAGE 3: PROJECT OVERALL DASHBOARD (Complete Spooling Progress View / DPR) */}
                    <div className={`ui-subpage-panel ${dashboardSubPage === 'project-overall' ? 'is-active' : ''}`}>
                      <div>
                        {(() => {
                          const hasMultiFilter = Array.isArray(dprSelectedDates) && dprSelectedDates.length > 0;
                          const activeDprData = (hasMultiFilter && dprData) ? dprData : dashboardData;

                          return (
                            <DprReportTable
                              projectName={activeProject}
                              activities={activeDprData.activities}
                              totalScope={activeDprData.total_scope}
                              dprHold={activeDprData.dpr_hold}
                              dprFieldMarkupPending={activeDprData.dpr_field_markup_pending}
                              manualAgScope={isOverride ? effAg : null}
                              manualUgScope={isOverride ? effUg : null}
                              manualTotalScope={isOverride ? effTot : null}
                              excelAgScope={exAg}
                              excelUgScope={exUg}
                              excelTotalScope={exTot}
                              effectiveAgScope={effAg}
                              effectiveUgScope={effUg}
                              effectiveTotalScope={effTot}
                              isManualOverride={isOverride}
                              onSaveManualScope={handleSaveManualScope}
                              onResetManualScope={handleResetManualScope}
                              isAdmin={canEditScope}
                              theme={theme}
                              availableDates={dashboardData?.available_dpr_dates || []}
                              selectedDates={dprSelectedDates}
                              onDatesChange={handleDprDatesChange}
                            />
                          );
                        })()}
                      </div>
                    </div>

                    {/* SUBPAGE 4: PROJECT ACTIVITY ANALYTICS */}
                    <div className={`ui-subpage-panel ${dashboardSubPage === 'activity-analytics' ? 'is-active' : ''}`}>
                      <div>
                        <ProjectActivityAnalyticsDashboard
                          projectName={activeProject}
                          activities={dashboardData.activities}
                          totalScope={dashboardData.total_scope}
                          lineNumbers={dashboardData.line_numbers || dashboardData.total_scope?.line_numbers}
                          manualAgScope={isOverride ? effAg : null}
                          manualUgScope={isOverride ? effUg : null}
                          manualTotalScope={isOverride ? effTot : null}
                          excelAgScope={exAg}
                          excelUgScope={exUg}
                          excelTotalScope={exTot}
                          effectiveAgScope={effAg}
                          effectiveUgScope={effUg}
                          effectiveTotalScope={effTot}
                          isManualOverride={isOverride}
                          onSaveManualScope={handleSaveManualScope}
                          onResetManualScope={handleResetManualScope}
                          isAdmin={canEditScope}
                          theme={theme}
                        />
                      </div>
                    </div>
                  </>
                );
              })()}
            </div>
          )}
        </main>

        {/* Application Global Footer (Developer Credit) */}
        <footer
          style={{
            marginTop: 'auto',
            padding: '16px 24px',
            borderTop: '1px solid var(--border-color)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            fontSize: '11.5px',
            color: 'var(--text-muted)',
            fontWeight: 500,
            userSelect: 'none',
            zIndex: 1,
            flexWrap: 'wrap'
          }}
        >
          <span style={{ fontWeight: 600 }}>Smart Tracking</span>
          <span>&bull;</span>
          <span>Designed &amp; Developed by</span>
          <strong style={{ fontWeight: 700, color: theme === 'dark' ? '#38BDF8' : 'var(--primary-blue)' }}>
            Jeevaprasanth Suresh
          </strong>
        </footer>
      </div>

      {/* =========================================================================
          SAVE DASHBOARD MODAL (ADMIN ONLY)
          ========================================================================= */}
      {isAdmin && (
        <SaveDashboardModal
          isOpen={showSaveModal}
          onClose={() => setShowSaveModal(false)}
          onSave={handleSaveDashboard}
          projectName={activeProject}
          loadedFiles={loadedFiles}
          selectedFilters={selectedFilters}
          isSaving={isSavingDashboard}
        />
      )}



      {/* =========================================================================
          DELETE DASHBOARD CONFIRMATION MODAL (ADMIN ONLY)
          ========================================================================= */}
      {isAdmin && dashboardToDelete && (
        <ConfirmationModal
          isOpen={Boolean(dashboardToDelete)}
          onClose={() => !isDeletingDashboard && setDashboardToDelete(null)}
          onConfirm={handleConfirmDeleteDashboard}
          isLoading={isDeletingDashboard}
          type="danger"
          title="Delete Dashboard?"
          description="Are you sure you want to permanently delete this dashboard?"
          details={[
            { label: 'Dashboard Name', value: dashboardToDelete.name }
          ]}
          note="This action cannot be undone."
          cancelLabel="Cancel"
          confirmLabel="Delete Dashboard"
          loadingText="Deleting..."
        />
      )}

      {/* =========================================================================
          RENAME DASHBOARD CARD MODAL (ADMIN ONLY)
          ========================================================================= */}
      {isAdmin && dashboardToRename && (
        <ModalBackdrop isOpen={Boolean(dashboardToRename)} onClose={() => !isRenamingDashboard && setDashboardToRename(null)}>
          <div
            style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border-color)',
              borderRadius: '24px',
              width: '100%',
              maxWidth: '420px',
              padding: '28px',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.35)',
              position: 'relative'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: '10px',
                  background: 'rgba(67, 85, 219, 0.12)',
                  color: 'var(--primary-blue)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}>
                  <Edit3 size={18} />
                </div>
                <div>
                  <h3 style={{ fontSize: '18px', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                    Rename Dashboard
                  </h3>
                  
                </div>
              </div>

              <button
                type="button"
                onClick={() => !isRenamingDashboard && setDashboardToRename(null)}
                style={{
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border-color)',
                  color: 'var(--text-muted)',
                  borderRadius: '8px',
                  width: '32px',
                  height: '32px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: isRenamingDashboard ? 'not-allowed' : 'pointer'
                }}
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={(e) => { e.preventDefault(); handleConfirmRenameDashboard(); }}>
              {/* Current Name (Read-Only) */}
              <div style={{ marginBottom: '16px' }}>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '6px', textTransform: 'uppercase' }}>
                  Current Name
                </label>
                <input
                  type="text"
                  readOnly
                  disabled
                  value={dashboardToRename.name || ''}
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    borderRadius: '10px',
                    background: 'var(--bg-input)',
                    border: '1px solid var(--border-color)',
                    color: 'var(--text-muted)',
                    fontSize: '13.5px',
                    outline: 'none',
                    boxSizing: 'border-box',
                    cursor: 'not-allowed',
                    opacity: 0.85
                  }}
                />
              </div>

              {/* New Dashboard Name (Prefilled, Editable) */}
              <div style={{ marginBottom: '22px' }}>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '6px', textTransform: 'uppercase' }}>
                  New Dashboard Name
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={renameInput}
                  onChange={(e) => setRenameInput(e.target.value)}
                  placeholder="Enter new dashboard name"
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    borderRadius: '10px',
                    background: 'var(--bg-input)',
                    border: '1.5px solid var(--border-focus)',
                    color: 'var(--text-primary)',
                    fontSize: '14px',
                    outline: 'none',
                    boxSizing: 'border-box'
                  }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <button
                  type="button"
                  disabled={isRenamingDashboard}
                  onClick={() => setDashboardToRename(null)}
                  style={{
                    background: 'var(--bg-input)',
                    border: '1px solid var(--border-color)',
                    color: 'var(--text-primary)',
                    borderRadius: '12px',
                    padding: '10px',
                    fontSize: '13px',
                    fontWeight: 600,
                    cursor: isRenamingDashboard ? 'not-allowed' : 'pointer'
                  }}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={isRenamingDashboard || !renameInput.trim()}
                  style={{
                    background: 'var(--gradient-primary)',
                    border: 'none',
                    color: '#FFFFFF',
                    borderRadius: '12px',
                    padding: '10px',
                    fontSize: '13px',
                    fontWeight: 700,
                    cursor: (isRenamingDashboard || !renameInput.trim()) ? 'not-allowed' : 'pointer',
                    boxShadow: '0 4px 14px rgba(124, 58, 237, 0.35)',
                    opacity: (isRenamingDashboard || !renameInput.trim()) ? 0.7 : 1
                  }}
                >
                  {isRenamingDashboard ? 'Saving...' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </ModalBackdrop>
      )}

      {/* =========================================================================
          UPDATE DASHBOARD CARD IMAGE MODAL (ADMIN ONLY)
          ========================================================================= */}
      {isAdmin && dashboardForImageUpdate && (
        <ModalBackdrop isOpen={Boolean(dashboardForImageUpdate)} onClose={() => !isUpdatingCardImage && setDashboardForImageUpdate(null)}>
          <div
            style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border-color)',
              borderRadius: '24px',
              width: '100%',
              maxWidth: '440px',
              padding: '28px',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.35)',
              position: 'relative'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: '10px',
                  background: 'rgba(67, 85, 219, 0.12)',
                  color: 'var(--primary-blue)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}>
                  <ImageIcon size={18} />
                </div>
                <div>
                  <h3 style={{ fontSize: '18px', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                    Change Project Image
                  </h3>
                  <p style={{ fontSize: '12px', color: 'var(--text-muted)', margin: 0 }}>
                    {dashboardForImageUpdate.name}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setDashboardForImageUpdate(null)}
                style={{
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border-color)',
                  color: 'var(--text-muted)',
                  borderRadius: '8px',
                  width: '32px',
                  height: '32px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer'
                }}
              >
                <X size={16} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', marginBottom: '20px' }}>
              <label style={{
                border: '1.5px dashed var(--border-color)',
                borderRadius: '14px',
                padding: '20px',
                textAlign: 'center',
                cursor: 'pointer',
                background: 'var(--bg-input)',
                display: 'block'
              }}>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/jpg,image/webp"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    if (file.size > 2.5 * 1024 * 1024) {
                      showToast('Image file exceeds 2.5MB limit.', 'error');
                      return;
                    }
                    const reader = new FileReader();
                    reader.onload = () => {
                      handleConfirmUpdateImage(reader.result);
                    };
                    reader.readAsDataURL(file);
                  }}
                />
                <ImageIcon size={22} style={{ color: 'var(--primary-blue)', margin: '0 auto 6px' }} />
                <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-primary)' }}>
                  Upload New Image
                </div>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
                  PNG, JPG or WebP (max 2.5MB)
                </div>
              </label>

              {dashboardForImageUpdate.image_url && (
                <button
                  type="button"
                  onClick={() => handleConfirmUpdateImage(null)}
                  disabled={isUpdatingCardImage}
                  style={{
                    background: 'rgba(239, 68, 68, 0.08)',
                    border: '1px solid rgba(239, 68, 68, 0.25)',
                    color: '#EF4444',
                    borderRadius: '10px',
                    padding: '9px',
                    fontSize: '12.5px',
                    fontWeight: 700,
                    cursor: isUpdatingCardImage ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px'
                  }}
                >
                  <Trash2 size={13} />
                  <span>Reset to Default Industrial Thumbnail</span>
                </button>
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={() => setDashboardForImageUpdate(null)}
                style={{
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border-color)',
                  color: 'var(--text-primary)',
                  borderRadius: '10px',
                  padding: '8px 16px',
                  fontSize: '12.5px',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                Close
              </button>
            </div>
          </div>
        </ModalBackdrop>
      )}

      {/* =========================================================================
          LIVE EXCEL WORKBOOK INGESTION & PROCESSING PROGRESS MODAL
          ========================================================================= */}
      {fileLoadingProgress.active && (
        <ModalBackdrop
          isOpen={fileLoadingProgress.active}
          style={{ backgroundColor: 'rgba(5, 11, 23, 0.78)', backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)' }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="progress-modal-title"
            style={{
              background: 'var(--bg-card)',
              border: '1.5px solid var(--border-color)',
              borderRadius: '24px',
              width: '100%',
              maxWidth: '480px',
              padding: '32px 28px',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)',
              position: 'relative',
              textAlign: 'center'
            }}
          >
            {/* Animated Pulse Icon */}
            <div style={{
              width: '56px',
              height: '56px',
              borderRadius: '16px',
              background: 'rgba(59, 130, 246, 0.12)',
              color: 'var(--primary-blue)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 16px',
              boxShadow: '0 0 20px rgba(59, 130, 246, 0.2)'
            }}>
              <Loader2 size={28} className="spin" />
            </div>

            <h3
              id="progress-modal-title"
              style={{
                fontSize: '18px',
                fontWeight: 800,
                color: 'var(--text-primary)',
                marginBottom: '6px'
              }}
            >
              Processing Engineering Data
            </h3>

            <p style={{
              fontSize: '13px',
              color: 'var(--primary-blue)',
              fontWeight: 700,
              marginBottom: '20px'
            }}>
              {fileLoadingProgress.stage}
            </p>

            {/* Progress Bar Container */}
            <div style={{
              width: '100%',
              height: '10px',
              background: 'var(--bg-input)',
              borderRadius: '999px',
              overflow: 'hidden',
              marginBottom: '12px',
              position: 'relative'
            }}>
              <div
                style={{
                  height: '100%',
                  width: `${fileLoadingProgress.percent}%`,
                  background: 'linear-gradient(90deg, #3B82F6 0%, #60A5FA 50%, #2563EB 100%)',
                  borderRadius: '999px',
                  transition: 'width 0.3s cubic-bezier(0.4, 0, 0.2, 1)'
                }}
              />
            </div>

            {/* Progress Percentage and Status Message */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: '12px',
              fontWeight: 600,
              color: 'var(--text-muted)',
              marginBottom: '10px'
            }}>
              <span style={{
                maxWidth: '340px',
                textAlign: 'left',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis'
              }}>
                {fileLoadingProgress.message}
              </span>
              <span style={{ fontWeight: 800, color: 'var(--text-primary)' }}>
                {fileLoadingProgress.percent}%
              </span>
            </div>

            {/* Stage Indicators */}
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              marginTop: '18px',
              paddingTop: '16px',
              borderTop: '1px solid var(--border-color)',
              fontSize: '10.5px',
              color: 'var(--text-muted)'
            }}>
              {['Reading', 'Main Sheet', 'Columns', 'Dataset', 'Analytics'].map((step, idx) => {
                const stepPercents = [15, 35, 55, 75, 90];
                const isPassed = fileLoadingProgress.percent >= stepPercents[idx];
                return (
                  <div key={step} style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: '4px',
                    color: isPassed ? 'var(--primary-blue)' : 'var(--text-muted)',
                    fontWeight: isPassed ? 700 : 500
                  }}>
                    <div style={{
                      width: '8px',
                      height: '8px',
                      borderRadius: '50%',
                      background: isPassed ? 'var(--primary-blue)' : 'var(--border-color)',
                      transition: 'background 0.2s'
                    }} />
                    <span>{step}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </ModalBackdrop>
      )}

      {/* =========================================================================
          PROJECT DETAILS MODAL (Triggered from Sidebar 3-Dot "Project Info")
          ========================================================================= */}
      <ProjectInfoModal
        isOpen={Boolean(dashboardForProjectInfo)}
        dashboard={dashboardForProjectInfo}
        statusInfo={dashboardForProjectInfo ? projectInfoStatuses[dashboardForProjectInfo.id] : null}
        onClose={() => setDashboardForProjectInfo(null)}
      />
    </div>
  );
}
