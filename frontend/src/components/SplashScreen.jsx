import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Sparkles, AlertCircle, Loader2, RefreshCw, Server, ArrowRight } from 'lucide-react';
import { apiFetch, getApiBase, setCentralServerUrl, syncRuntimeApiBase } from '../config/api.js';
import refineryBg from '../assets/diatrack-refinery-login-bg.webp';

const STARTUP_CONNECT_TIMEOUT_MS = 20000;
const HEALTH_REQUEST_TIMEOUT_MS = 2500;

function isTransientStartupErr(err) {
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
    msg.includes('connection refused')
  );
}

function formatStartupErrorTitle(code) {
  switch (code) {
    case 'PORT_IN_USE':
      return 'Backend Port Conflict Detected';
    case 'BACKEND_NOT_FOUND':
      return 'Backend Engine Missing';
    case 'PROCESS_CRASHED':
      return 'FastAPI Engine Stopped Unexpectedly';
    case 'DATABASE_UNAVAILABLE':
      return 'Local Database Unavailable';
    case 'INVALID_CONFIG':
      return 'Invalid Server URL Configuration';
    case 'NETWORK_ERROR':
      return 'Network Connection Failure';
    case 'API_TIMEOUT':
    default:
      return 'Smart Tracking Server Connection Timed Out';
  }
}

export default function SplashScreen({ onComplete }) {
  const [progressPercent, setProgressPercent] = useState(10);
  const [statusMessage, setStatusMessage] = useState('Initializing runtime environment...');
  const [hasError, setHasError] = useState(false);
  const [errorInfo, setErrorInfo] = useState(null);
  const [isRetrying, setIsRetrying] = useState(false);
  const [isEditingServer, setIsEditingServer] = useState(false);
  const [serverInput, setServerInput] = useState('');
  const [isSavingServer, setIsSavingServer] = useState(false);
  const isCompletedRef = useRef(false);
  const isCancelledRef = useRef(false);
  const electronStatusRef = useRef(null);

  const finishStartup = useCallback((payload = {}) => {
    if (isCompletedRef.current || isCancelledRef.current) return;
    isCompletedRef.current = true;
    console.info('[Startup][Complete] Closing SplashScreen and opening Smart Tracking workspace.', payload?.startupWarning || 'Healthy');
    onComplete(payload);
  }, [onComplete]);

  useEffect(() => {
    const api = typeof window !== 'undefined' ? window.electronAPI : null;
    if (!api) return undefined;

    const applyStatus = (status) => {
      if (!status) return;
      electronStatusRef.current = status;
      if (status.url) {
        const synced = syncRuntimeApiBase(status.url);
        console.info(`[Startup][IPC] Electron backend-status: ready=${status.ready}, stage=${status.stage}, url=${synced || status.url}`);
      }
    };

    if (typeof api.getBackendStatus === 'function') {
      api.getBackendStatus().then(applyStatus).catch(() => {});
    }
    const unsub = typeof api.onBackendStatus === 'function' ? api.onBackendStatus(applyStatus) : null;
    return () => {
      if (typeof unsub === 'function') unsub();
    };
  }, []);

  const runStartupSequence = useCallback(async () => {
    setHasError(false);
    setErrorInfo(null);
    isCancelledRef.current = false;
    isCompletedRef.current = false;

    const startupBeginTs = Date.now();
    let startupWarning = null;
    let preloadedDashboards = null;

    try {
      // =========================================================================
      // STAGE 1: Application Initialization & Electron Bridge (0 -> 20%)
      // =========================================================================
      console.info('[Startup][Init] Stage 1: Initializing desktop runtime & syncing API URL...');
      setProgressPercent(18);
      setStatusMessage('Initializing runtime environment & loading user settings...');

      const api = typeof window !== 'undefined' ? window.electronAPI : null;
      if (api && typeof api.getBackendStatus === 'function') {
        try {
          const st = await api.getBackendStatus();
          electronStatusRef.current = st;
          if (st?.url) syncRuntimeApiBase(st.url);
        } catch (ipcErr) {
          console.warn('[Startup][IPC] Could not read initial Electron backend status:', ipcErr);
        }
      }
      await new Promise((r) => setTimeout(r, 80));
      if (isCancelledRef.current) return;

      // =========================================================================
      // STAGE 2: Caching Backgrounds & Assets (20 -> 40%)
      // =========================================================================
      console.info('[Startup][Assets] Stage 2: Pre-loading UI assets...');
      setStatusMessage('Pre-loading UI assets...');
      await Promise.race([
        new Promise((resolve) => {
          try {
            const img = new Image();
            img.src = refineryBg || './diatrack-refinery-login-bg.webp';
            if (img.complete) {
              resolve(true);
            } else {
              img.onload = () => resolve(true);
              img.onerror = () => resolve(false);
            }
          } catch {
            resolve(false);
          }
        }),
        new Promise((resolve) => setTimeout(() => resolve(true), 1200))
      ]);
      setProgressPercent(40);
      if (isCancelledRef.current) return;

      // =========================================================================
      // STAGE 3: FastAPI Backend Health Verification (40 -> 75%, max 10s timeout)
      // =========================================================================
      console.info(`[Startup][Backend] Stage 3: Connecting to FastAPI at ${getApiBase()} (timeout=${STARTUP_CONNECT_TIMEOUT_MS}ms)...`);
      setStatusMessage('Connecting to local FastAPI analytics engine...');

      let backendReady = false;
      let healthData = null;
      let lastFetchError = null;
      let attempts = 0;
      const deadline = Date.now() + STARTUP_CONNECT_TIMEOUT_MS;

      while (!backendReady && Date.now() < deadline && !isCancelledRef.current) {
        const ipcStatus = electronStatusRef.current;
        if (ipcStatus && ipcStatus.stage === 'failed' && ipcStatus.errorCode && ipcStatus.errorCode !== 'API_TIMEOUT') {
          console.error('[Startup][Backend] Electron reported startup failure:', ipcStatus);
          setHasError(true);
          setErrorInfo({
            code: ipcStatus.errorCode,
            message: ipcStatus.errorMessage || 'Backend service failed to start.',
            targetUrl: getApiBase()
          });
          setStatusMessage(ipcStatus.errorMessage || 'Smart Tracking services could not be started.');
          return;
        }

        if (ipcStatus?.url) {
          syncRuntimeApiBase(ipcStatus.url);
        }

        attempts++;
        const remaining = deadline - Date.now();
        if (remaining <= 0) break;

        try {
          const res = await apiFetch('/health', { timeoutMs: Math.min(HEALTH_REQUEST_TIMEOUT_MS, remaining), silent: true });
          if (res.ok) {
            const json = await res.json();
            if (json && (json.status === 'healthy' || json.status === 'degraded' || json.app)) {
              backendReady = true;
              healthData = json;
              console.info(`[Startup][Backend] /api/health confirmed on attempt #${attempts}:`, json);
              break;
            }
            lastFetchError = 'Unexpected /api/health payload';
          } else {
            lastFetchError = `HTTP ${res.status} from /api/health`;
          }
        } catch (err) {
          lastFetchError = err?.name === 'AbortError'
            ? 'Health check request timed out'
            : (err?.message || 'Network connection error');
        }

        const elapsedRatio = Math.min((Date.now() - startupBeginTs) / STARTUP_CONNECT_TIMEOUT_MS, 1);
        setProgressPercent(Math.min(40 + Math.round(elapsedRatio * 34), 74));

        const waitLeft = deadline - Date.now();
        if (waitLeft > 0) {
          await new Promise((r) => setTimeout(r, Math.min(450, waitLeft)));
        }
      }

      if (!backendReady && !isCancelledRef.current) {
        const ipcStatus = electronStatusRef.current;
        const diagnosedCode = ipcStatus?.errorCode || (lastFetchError?.toLowerCase().includes('fetch') ? 'NETWORK_ERROR' : 'API_TIMEOUT');
        const diagnosedMsg = ipcStatus?.errorMessage || `Backend did not respond within ${Math.round(STARTUP_CONNECT_TIMEOUT_MS / 1000)} seconds (${lastFetchError || 'connection refused'}).`;
        console.error(`[Startup][Backend] Connection failed (${diagnosedCode}): ${diagnosedMsg}`);
        setHasError(true);
        setErrorInfo({
          code: diagnosedCode,
          message: diagnosedMsg,
          targetUrl: getApiBase()
        });
        setStatusMessage(diagnosedMsg);
        return;
      }

      setProgressPercent(75);
      if (isCancelledRef.current) return;

      // =========================================================================
      // STAGE 4: Database & Authentication Verification (75 -> 88%, non-blocking)
      // =========================================================================
      console.info('[Startup][Database] Stage 4: Verifying SQLite database and session profile...');
      setStatusMessage('Verifying database connection & user settings...');

      if (healthData && healthData.database_ok === false) {
        const dbMsg = `Local SQLite database unavailable: ${healthData.database_error || 'check file permissions'}`;
        console.warn('[Startup][Database]', dbMsg);
        startupWarning = {
          code: 'DATABASE_UNAVAILABLE',
          message: dbMsg,
          targetUrl: getApiBase()
        };
      }

      const token = (() => {
        try {
          return localStorage.getItem('smart_tracking_token') || localStorage.getItem('smartspooling_token') || localStorage.getItem('diatrack_token') || 'smarttracking-desktop-token';
        } catch {
          return 'smarttracking-desktop-token';
        }
      })();

      try {
        const authRes = await apiFetch('/auth/me', {
          timeoutMs: 2500,
          silent: true,
          headers: { 'Authorization': `Bearer ${token}` }
        });
        if (!authRes.ok) {
          console.warn(`[Startup][Auth] Optional /api/auth/me returned HTTP ${authRes.status}; continuing with desktop session.`);
        } else {
          console.info('[Startup][Auth] Session verification completed.');
        }
      } catch (authErr) {
        console.warn('[Startup][Auth] Auth verification skipped due to optional service error:', authErr?.message || authErr);
      }

      setProgressPercent(88);
      if (isCancelledRef.current) return;

      // =========================================================================
      // STAGE 5: Dashboard Data Preload (88 -> 96%, silent background fallback)
      // Never emit a temporary DASHBOARD_LOAD_WARNING banner during normal startup:
      // if preload is still warming up or transiently aborted, App.jsx will show
      // a loading state and retry /api/dashboards automatically.
      // =========================================================================
      console.info('[Startup][Dashboards] Stage 5: Loading saved project dashboards...');
      setStatusMessage('Loading project dashboards...');
      for (let dashAttempt = 0; dashAttempt < 2 && !isCancelledRef.current; dashAttempt++) {
        try {
          const dashRes = await apiFetch('/dashboards', {
            timeoutMs: 6000,
            silent: true,
            headers: { 'Authorization': `Bearer ${token}` }
          });
          if (dashRes.ok) {
            const dashJson = await dashRes.json();
            preloadedDashboards = dashJson?.dashboards || [];
            console.info(`[Startup][Dashboards] Loaded ${preloadedDashboards.length} saved dashboard(s).`);
            break;
          }
          if (dashRes.status >= 500 && dashAttempt === 0) {
            await new Promise((r) => setTimeout(r, 500));
            continue;
          }
          console.info(`[Startup][Dashboards] Preload deferred (HTTP ${dashRes.status}); App workspace will retry automatically.`);
          break;
        } catch (dashErr) {
          if (isTransientStartupErr(dashErr) && dashAttempt === 0 && !isCancelledRef.current) {
            await new Promise((r) => setTimeout(r, 500));
            continue;
          }
          console.info('[Startup][Dashboards] Preload deferred during initialization; App workspace will retry automatically.');
          break;
        }
      }

      setProgressPercent(96);
      if (isCancelledRef.current) return;

      // =========================================================================
      // STAGE 6: Startup Complete (100%)
      // =========================================================================
      setProgressPercent(100);
      setStatusMessage('Launching Smart Tracking...');
      await new Promise((r) => setTimeout(r, 140));

      finishStartup({
        degraded: Boolean(startupWarning),
        startupWarning,
        preloadedDashboards
      });
    } catch (err) {
      console.error('[Startup] Unexpected exception during startup sequence:', err);
      setHasError(true);
      setErrorInfo({
        code: 'STARTUP_EXCEPTION',
        message: err?.message || 'Unexpected error while initializing Smart Tracking.',
        targetUrl: getApiBase()
      });
      setStatusMessage('Smart Tracking services could not be started.');
    }
  }, [finishStartup]);

  const handleRetryConnection = useCallback(async () => {
    if (isRetrying) return;
    setIsRetrying(true);
    setHasError(false);
    setProgressPercent(25);
    setStatusMessage('Retrying connection to Smart Tracking analytics engine...');
    console.info('[Startup][Retry] User clicked Retry Connection.');

    try {
      const api = typeof window !== 'undefined' ? window.electronAPI : null;
      if (api && typeof api.retryBackend === 'function') {
        const res = await api.retryBackend();
        electronStatusRef.current = res;
        if (res?.url) syncRuntimeApiBase(res.url);
      }
    } catch (err) {
      console.warn('[Startup][Retry] Electron retryBackend error:', err);
    } finally {
      setIsRetrying(false);
    }

    runStartupSequence();
  }, [isRetrying, runStartupSequence]);

  const handleContinueAnyway = useCallback(() => {
    const fallbackWarning = errorInfo || {
      code: 'API_TIMEOUT',
      message: 'Backend analytics engine is currently unavailable. Some features may require retrying the connection.',
      targetUrl: getApiBase()
    };
    finishStartup({
      degraded: true,
      startupWarning: fallbackWarning,
      preloadedDashboards: []
    });
  }, [errorInfo, finishStartup]);

  useEffect(() => {
    runStartupSequence();
    return () => {
      isCancelledRef.current = true;
    };
  }, [runStartupSequence]);

  return (
    <div
      style={{
        height: '100vh',
        width: '100vw',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'linear-gradient(135deg, #050B17 0%, #0A1935 50%, #030814 100%)',
        color: '#FFFFFF',
        fontFamily: 'Arial, sans-serif',
        position: 'relative',
        overflow: 'hidden',
        userSelect: 'none'
      }}
    >
      <style>{`
        @keyframes splashLogoFade {
          0% { opacity: 0; transform: scale(0.92); }
          100% { opacity: 1; transform: scale(1); }
        }
        @keyframes splashTitleSlide {
          0% { opacity: 0; transform: translateY(10px); }
          100% { opacity: 1; transform: translateY(0); }
        }
        @keyframes splashCreditFade {
          0% { opacity: 0; }
          100% { opacity: 1; }
        }
      `}</style>
      {/* Background cinematic radial lighting */}
      <div
        style={{
          position: 'absolute',
          width: '700px',
          height: '700px',
          background: 'radial-gradient(circle, rgba(37, 99, 235, 0.18) 0%, transparent 68%)',
          borderRadius: '50%',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          pointerEvents: 'none'
        }}
      />
      <div
        style={{
          position: 'absolute',
          width: '400px',
          height: '400px',
          background: 'radial-gradient(circle, rgba(6, 182, 212, 0.12) 0%, transparent 70%)',
          borderRadius: '50%',
          top: '30%',
          right: '25%',
          pointerEvents: 'none'
        }}
      />

      <div
        style={{
          position: 'relative',
          zIndex: 1,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
          width: '100%',
          maxWidth: '520px',
          padding: '0 28px'
        }}
      >
        {/* Animated Smart Tracking Logo Shell */}
        <div
          style={{
            width: '84px',
            height: '84px',
            borderRadius: '24px',
            background: hasError
              ? 'linear-gradient(135deg, #DC2626 0%, #991B1B 100%)'
              : 'linear-gradient(135deg, #2563EB 0%, #1D4ED8 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: hasError
              ? '0 16px 36px rgba(220, 38, 38, 0.45)'
              : '0 16px 36px rgba(37, 99, 235, 0.45)',
            marginBottom: '20px',
            position: 'relative',
            animation: 'splashLogoFade 0.6s ease-out'
          }}
        >
          {hasError ? (
            <AlertCircle size={42} style={{ color: '#FFFFFF' }} />
          ) : (
            <Sparkles size={42} style={{ color: '#FFFFFF' }} />
          )}
          <div
            style={{
              position: 'absolute',
              inset: '-4px',
              borderRadius: '28px',
              border: hasError
                ? '1.5px solid rgba(248, 113, 113, 0.4)'
                : '1.5px solid rgba(56, 189, 248, 0.4)',
              pointerEvents: 'none'
            }}
          />
        </div>

        {/* Title & Central Piping Support Center Branding */}
        <div style={{ animation: 'splashTitleSlide 0.7s cubic-bezier(0.16, 1, 0.3, 1)', marginBottom: '24px' }}>
          <h1
            style={{
              fontSize: '28px',
              fontWeight: 850,
              letterSpacing: '1px',
              textTransform: 'uppercase',
              margin: '0 0 6px 0',
              textShadow: '0 2px 14px rgba(0,0,0,0.6)',
              background: 'linear-gradient(180deg, #FFFFFF 0%, #E2E8F0 100%)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent'
            }}
          >
            SMART TRACKING
          </h1>
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '2px',
              alignItems: 'center'
            }}
          >
            <span
              style={{
                fontSize: '13px',
                fontWeight: 800,
                color: '#38BDF8',
                letterSpacing: '1.5px',
                textTransform: 'uppercase'
              }}
            >
              CPSC
            </span>
            <span
              style={{
                fontSize: '12px',
                fontWeight: 500,
                color: '#94A3B8',
                letterSpacing: '0.4px'
              }}
            >
              Central Piping Support Center
            </span>
          </div>
        </div>

        {hasError ? (
          /* Central Server Startup Availability Check (Multi-PC Shared Access) */
          <div
            style={{
              background: 'rgba(239, 68, 68, 0.12)',
              border: '1.5px solid rgba(239, 68, 68, 0.35)',
              borderRadius: '16px',
              padding: '22px 24px',
              width: '100%',
              marginBottom: '20px',
              backdropFilter: 'blur(10px)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '12px'
            }}
          >
            <h3 style={{ fontSize: '19px', fontWeight: 800, margin: 0, color: '#FCA5A5' }}>
              {formatStartupErrorTitle(errorInfo?.code)}
            </h3>
            <p style={{ fontSize: '13px', color: '#CBD5E1', margin: 0, lineHeight: 1.5 }}>
              {errorInfo?.message || 'Unable to connect to the Smart Tracking analytics engine within 20 seconds.'}
            </p>
            <div
              style={{
                fontSize: '11.5px',
                color: '#93C5FD',
                background: 'rgba(15, 23, 42, 0.6)',
                padding: '5px 12px',
                borderRadius: '8px',
                fontFamily: 'monospace',
                border: '1px solid rgba(59, 130, 246, 0.25)',
                wordBreak: 'break-all'
              }}
            >
              Target: {errorInfo?.targetUrl || getApiBase()}
            </div>

            {isEditingServer ? (
              <div style={{ width: '100%', marginTop: '4px' }}>
                <label style={{ display: 'block', fontSize: '12px', color: '#CBD5E1', marginBottom: '6px', textAlign: 'left' }}>
                  Enter Central Server Address:
                </label>
                <input
                  type="text"
                  value={serverInput}
                  onChange={(e) => setServerInput(e.target.value)}
                  placeholder="e.g. http://192.168.1.100:8001 or http://127.0.0.1:8001"
                  autoFocus
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    borderRadius: '9px',
                    border: '1.5px solid rgba(255, 255, 255, 0.3)',
                    background: 'rgba(15, 23, 42, 0.9)',
                    color: '#FFFFFF',
                    fontSize: '13px',
                    outline: 'none',
                    boxSizing: 'border-box',
                    marginBottom: '10px'
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      if (serverInput.trim()) {
                        setIsSavingServer(true);
                        setCentralServerUrl(serverInput.trim()).then(() => {
                          setIsSavingServer(false);
                          setIsEditingServer(false);
                          runStartupSequence();
                        });
                      }
                    }
                  }}
                />
                <div style={{ display: 'flex', gap: '8px', justifyContent: 'center' }}>
                  <button
                    type="button"
                    disabled={isSavingServer}
                    onClick={async () => {
                      if (!serverInput.trim()) return;
                      setIsSavingServer(true);
                      await setCentralServerUrl(serverInput.trim());
                      setIsSavingServer(false);
                      setIsEditingServer(false);
                      runStartupSequence();
                    }}
                    style={{
                      background: 'linear-gradient(135deg, #2563EB 0%, #1D4ED8 100%)',
                      color: '#FFFFFF',
                      border: 'none',
                      borderRadius: '8px',
                      padding: '8px 18px',
                      fontSize: '12.5px',
                      fontWeight: 700,
                      cursor: 'pointer'
                    }}
                  >
                    {isSavingServer ? 'Connecting...' : 'Save & Connect'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsEditingServer(false)}
                    style={{
                      background: 'rgba(255, 255, 255, 0.1)',
                      color: '#CBD5E1',
                      border: '1px solid rgba(255, 255, 255, 0.2)',
                      borderRadius: '8px',
                      padding: '8px 14px',
                      fontSize: '12.5px',
                      cursor: 'pointer'
                    }}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', gap: '10px', marginTop: '6px', flexWrap: 'wrap', justifyContent: 'center' }}>
                <button
                  type="button"
                  disabled={isRetrying}
                  onClick={handleRetryConnection}
                  style={{
                    background: 'linear-gradient(135deg, #2563EB 0%, #1D4ED8 100%)',
                    color: '#FFFFFF',
                    border: 'none',
                    borderRadius: '10px',
                    padding: '9px 20px',
                    fontSize: '13px',
                    fontWeight: 700,
                    cursor: isRetrying ? 'wait' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  <RefreshCw size={14} />
                  {isRetrying ? 'Retrying...' : 'Retry Connection'}
                </button>
                <button
                  type="button"
                  onClick={handleContinueAnyway}
                  style={{
                    background: 'rgba(245, 158, 11, 0.16)',
                    color: '#FDE68A',
                    border: '1px solid rgba(245, 158, 11, 0.35)',
                    borderRadius: '10px',
                    padding: '9px 16px',
                    fontSize: '13px',
                    fontWeight: 650,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  <ArrowRight size={14} />
                  Continue to App
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setServerInput(getApiBase().replace(/\/api\/?$/, ''));
                    setIsEditingServer(true);
                  }}
                  style={{
                    background: 'rgba(255, 255, 255, 0.12)',
                    color: '#F1F5F9',
                    border: '1px solid rgba(255, 255, 255, 0.25)',
                    borderRadius: '10px',
                    padding: '9px 16px',
                    fontSize: '13px',
                    fontWeight: 650,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  <Server size={14} />
                  Change Server URL
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (typeof window !== 'undefined' && window.electronAPI?.openAppDataFolder) {
                      window.electronAPI.openAppDataFolder();
                    }
                  }}
                  style={{
                    background: 'rgba(255, 255, 255, 0.08)',
                    color: '#CBD5E1',
                    border: '1px solid rgba(255, 255, 255, 0.18)',
                    borderRadius: '10px',
                    padding: '9px 14px',
                    fontSize: '13px',
                    fontWeight: 600,
                    cursor: 'pointer'
                  }}
                >
                  Open Logs
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (typeof window !== 'undefined' && window.electronAPI?.closeWindow) {
                      window.electronAPI.closeWindow();
                    } else {
                      window.close();
                    }
                  }}
                  style={{
                    background: 'rgba(239, 68, 68, 0.18)',
                    color: '#FCA5A5',
                    border: '1px solid rgba(239, 68, 68, 0.3)',
                    borderRadius: '10px',
                    padding: '9px 14px',
                    fontSize: '13px',
                    fontWeight: 650,
                    cursor: 'pointer'
                  }}
                >
                  Exit
                </button>
              </div>
            )}
          </div>
        ) : (
          /* Minimalist Loading Progress & Message */
          <div style={{ width: '100%', maxWidth: '400px', margin: '0 auto' }}>
            {/* Current Loading Message & Progress % */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '10px',
                marginBottom: '10px',
                minHeight: '22px'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                <Loader2 size={14} className="spin" style={{ color: '#38BDF8', flexShrink: 0 }} />
                <span
                  style={{
                    fontSize: '12.5px',
                    fontWeight: 500,
                    color: '#CBD5E1',
                    lineHeight: 1.4,
                    textAlign: 'left',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap'
                  }}
                >
                  {statusMessage}
                </span>
              </div>
              <span
                style={{
                  fontSize: '12px',
                  fontWeight: 700,
                  color: '#38BDF8',
                  fontFamily: 'monospace',
                  flexShrink: 0
                }}
              >
                {progressPercent}%
              </span>
            </div>

            {/* Real Progress Bar */}
            <div
              style={{
                width: '100%',
                height: '6px',
                background: 'rgba(255, 255, 255, 0.1)',
                borderRadius: '12px',
                overflow: 'hidden',
                marginBottom: '6px',
                boxShadow: 'inset 0 1px 3px rgba(0,0,0,0.5)'
              }}
            >
              <div
                style={{
                  width: `${progressPercent}%`,
                  height: '100%',
                  background: 'linear-gradient(90deg, #2563EB 0%, #38BDF8 80%, #67E8F9 100%)',
                  borderRadius: '12px',
                  transition: 'width 0.35s cubic-bezier(0.4, 0, 0.2, 1)',
                  boxShadow: '0 0 12px rgba(56, 189, 248, 0.7)'
                }}
              />
            </div>
          </div>
        )}

        {/* Developer Credit */}
        <div
          style={{
            marginTop: '26px',
            paddingTop: '16px',
            borderTop: '1px solid rgba(255, 255, 255, 0.08)',
            width: '100%',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: '3px',
            animation: 'splashCreditFade 0.9s ease-out',
            userSelect: 'none'
          }}
        >
          <span
            style={{
              fontSize: '11px',
              fontWeight: 500,
              color: '#94A3B8',
              letterSpacing: '0.3px'
            }}
          >
            Designed &amp; Developed by
          </span>
          <span
            style={{
              fontSize: '12px',
              fontWeight: 700,
              color: '#38BDF8',
              letterSpacing: '0.5px'
            }}
          >
            Jeevaprasanth Suresh
          </span>
        </div>
      </div>
    </div>
  );
}
