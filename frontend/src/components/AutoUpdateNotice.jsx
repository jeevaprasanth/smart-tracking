import React, { useEffect, useState, useRef } from 'react';
import { Download, RefreshCw, CheckCircle2, AlertCircle, Loader2, Sparkles, X, RotateCcw } from 'lucide-react';

function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  return mb >= 1 ? `${mb.toFixed(1)} MB` : `${(bytes / 1024).toFixed(0)} KB`;
}

export default function AutoUpdateNotice({ theme = 'light' }) {
  const isElectron = typeof window !== 'undefined' && Boolean(window.electronAPI?.onUpdateStatus);
  const [updateState, setUpdateState] = useState(null);
  const [isPromptDismissed, setIsPromptDismissed] = useState(false);
  const [isBannerHidden, setIsBannerHidden] = useState(false);
  const lastPromptVersionRef = useRef(null);
  const autoHideTimerRef = useRef(null);

  useEffect(() => {
    if (!isElectron) return undefined;

    let mounted = true;
    const applyState = (next) => {
      if (!mounted || !next) return;
      setUpdateState(next);

      if (autoHideTimerRef.current) {
        clearTimeout(autoHideTimerRef.current);
        autoHideTimerRef.current = null;
      }

      if (next.status === 'checking' || next.status === 'available' || next.status === 'downloading' || next.status === 'downloaded' || next.status === 'installing') {
        setIsBannerHidden(false);
      }

      if (next.status === 'downloaded' && next.downloadedVersion && lastPromptVersionRef.current !== next.downloadedVersion) {
        lastPromptVersionRef.current = next.downloadedVersion;
        setIsPromptDismissed(false);
      }

      if (next.status === 'not-available') {
        if (next.manual) {
          setIsBannerHidden(false);
          autoHideTimerRef.current = setTimeout(() => {
            if (mounted) setIsBannerHidden(true);
          }, 4500);
        } else {
          setIsBannerHidden(true);
        }
      }

      if (next.status === 'error' && !next.manual) {
        setIsBannerHidden(true);
      } else if (next.status === 'error' && next.manual) {
        setIsBannerHidden(false);
      }
    };

    window.electronAPI.getUpdateStatus?.().then(applyState).catch(() => {});
    const unsubscribe = window.electronAPI.onUpdateStatus?.(applyState);

    return () => {
      mounted = false;
      if (autoHideTimerRef.current) clearTimeout(autoHideTimerRef.current);
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, [isElectron]);

  if (!isElectron || !updateState) return null;

  const { status, currentVersion, availableVersion, downloadedVersion, progress, error, releaseNotes, manual } = updateState;

  const isActiveBanner =
    !isBannerHidden &&
    ['checking', 'available', 'downloading', 'downloaded', 'installing', 'error'].concat(manual ? ['not-available'] : []).includes(status);

  const showRestartModal = status === 'downloaded' && !isPromptDismissed;

  const handleInstall = () => {
    window.electronAPI?.installUpdate?.();
  };

  const handleRetryCheck = () => {
    window.electronAPI?.checkForUpdates?.();
  };

  const isDark = theme === 'dark';
  const percent = Math.max(0, Math.min(100, Number(progress?.percent || 0)));

  return (
    <>
      {/* 1. Restart Prompt Modal when update download completes */}
      {showRestartModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 100000,
            background: 'rgba(15, 23, 42, 0.55)',
            backdropFilter: 'blur(6px)',
            WebkitBackdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px'
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '460px',
              background: 'var(--bg-card)',
              border: '1px solid var(--border-color)',
              borderRadius: '16px',
              boxShadow: '0 24px 48px -12px rgba(0, 0, 0, 0.35)',
              overflow: 'hidden',
              color: 'var(--text-primary)'
            }}
          >
            <div
              style={{
                padding: '18px 22px',
                background: isDark
                  ? 'linear-gradient(135deg, rgba(6, 182, 212, 0.16) 0%, rgba(37, 99, 235, 0.14) 100%)'
                  : 'linear-gradient(135deg, rgba(6, 182, 212, 0.12) 0%, rgba(37, 99, 235, 0.08) 100%)',
                borderBottom: '1px solid var(--border-color)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '12px'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div
                  style={{
                    width: '38px',
                    height: '38px',
                    borderRadius: '10px',
                    background: 'rgba(16, 185, 129, 0.16)',
                    border: '1px solid rgba(16, 185, 129, 0.35)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#10B981',
                    flexShrink: 0
                  }}
                >
                  <Sparkles size={19} />
                </div>
                <div>
                  <div style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text-primary)' }}>
                    Update Downloaded — Ready to Install
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '2px' }}>
                    Smart Tracking v{downloadedVersion || availableVersion} (current: v{currentVersion})
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsPromptDismissed(true)}
                title="Dismiss for now"
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  padding: '4px',
                  borderRadius: '6px'
                }}
              >
                <X size={16} />
              </button>
            </div>

            <div style={{ padding: '18px 22px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <p style={{ margin: 0, fontSize: '13.5px', lineHeight: 1.55, color: 'var(--text-secondary)' }}>
                A new version of Smart Tracking has finished downloading in the background. Restart the application now to install the update automatically. Your dashboards, SQLite databases, and settings will remain intact.
              </p>

              {releaseNotes && (
                <div
                  style={{
                    maxHeight: '110px',
                    overflowY: 'auto',
                    padding: '10px 12px',
                    borderRadius: '10px',
                    background: 'var(--bg-input)',
                    border: '1px solid var(--border-color)',
                    fontSize: '12px',
                    lineHeight: 1.5,
                    color: 'var(--text-secondary)',
                    whiteSpace: 'pre-wrap'
                  }}
                >
                  {releaseNotes.replace(/<[^>]+>/g, '').trim()}
                </div>
              )}
            </div>

            <div
              style={{
                padding: '14px 22px 18px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'flex-end',
                gap: '10px',
                borderTop: '1px solid var(--border-color)'
              }}
            >
              <button
                type="button"
                onClick={() => setIsPromptDismissed(true)}
                style={{
                  padding: '8px 14px',
                  borderRadius: '9px',
                  border: '1px solid var(--border-color)',
                  background: 'var(--bg-input)',
                  color: 'var(--text-secondary)',
                  fontSize: '12.5px',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                Later (Install on Exit)
              </button>

              <button
                type="button"
                onClick={handleInstall}
                style={{
                  padding: '8px 16px',
                  borderRadius: '9px',
                  border: 'none',
                  background: 'linear-gradient(135deg, #0284C7 0%, #06B6D4 100%)',
                  color: '#FFFFFF',
                  fontSize: '12.5px',
                  fontWeight: 700,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '7px',
                  cursor: 'pointer',
                  boxShadow: '0 4px 12px rgba(6, 182, 212, 0.35)'
                }}
              >
                <RotateCcw size={14} />
                <span>Restart &amp; Install Now</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2. Bottom-Right Live Auto-Update Status Pill */}
      {isActiveBanner && (
        <div
          style={{
            position: 'fixed',
            bottom: '18px',
            right: '20px',
            zIndex: 99990,
            width: '340px',
            maxWidth: 'calc(100vw - 40px)',
            background: 'var(--bg-card)',
            border: '1px solid var(--border-color)',
            borderRadius: '12px',
            padding: '12px 14px',
            boxShadow: '0 14px 32px rgba(0, 0, 0, 0.18)',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{ flexShrink: 0, display: 'flex', alignItems: 'center' }}>
              {(status === 'checking' || status === 'installing') && (
                <Loader2 size={17} style={{ color: '#06B6D4', animation: 'spin 1s linear infinite' }} />
              )}
              {(status === 'available' || status === 'downloading') && (
                <Download size={17} style={{ color: '#0284C7' }} />
              )}
              {(status === 'downloaded' || status === 'not-available') && (
                <CheckCircle2 size={17} style={{ color: '#10B981' }} />
              )}
              {status === 'error' && (
                <AlertCircle size={17} style={{ color: '#EF4444' }} />
              )}
            </div>

            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--text-primary)' }}>
                {status === 'checking' && 'Checking for updates...'}
                {status === 'available' && `Update available (v${availableVersion})`}
                {status === 'downloading' && `Downloading update (v${availableVersion || ''})`}
                {status === 'downloaded' && `Update v${downloadedVersion || availableVersion} — Ready to install`}
                {status === 'installing' && 'Ready to install — Restarting...'}
                {status === 'not-available' && (updateState.message || `Up to date (v${currentVersion})`)}
                {status === 'error' && 'Update check failed'}
              </div>

              {status === 'downloading' && progress && (
                <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
                  {percent.toFixed(1)}% {progress.total > 0 ? `(${formatBytes(progress.transferred)} / ${formatBytes(progress.total)})` : ''}
                  {progress.bytesPerSecond > 0 ? ` • ${formatBytes(progress.bytesPerSecond)}/s` : ''}
                </div>
              )}

              {status === 'error' && error && (
                <div style={{ fontSize: '11px', color: '#EF4444', marginTop: '2px', wordBreak: 'break-word' }}>
                  {error}
                </div>
              )}
            </div>

            {status === 'downloaded' && (
              <button
                type="button"
                onClick={handleInstall}
                style={{
                  padding: '5px 10px',
                  borderRadius: '7px',
                  border: 'none',
                  background: '#10B981',
                  color: '#FFFFFF',
                  fontSize: '11.5px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  flexShrink: 0
                }}
              >
                Restart
              </button>
            )}

            {status === 'error' && (
              <button
                type="button"
                onClick={handleRetryCheck}
                title="Retry check"
                style={{
                  padding: '4px 8px',
                  borderRadius: '7px',
                  border: '1px solid var(--border-color)',
                  background: 'var(--bg-input)',
                  color: 'var(--text-primary)',
                  fontSize: '11px',
                  fontWeight: 600,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  cursor: 'pointer',
                  flexShrink: 0
                }}
              >
                <RefreshCw size={12} />
                <span>Retry</span>
              </button>
            )}

            {status !== 'installing' && (
              <button
                type="button"
                onClick={() => setIsBannerHidden(true)}
                title="Hide"
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: 'var(--text-muted)',
                  cursor: 'pointer',
                  padding: '3px',
                  borderRadius: '5px',
                  flexShrink: 0
                }}
              >
                <X size={14} />
              </button>
            )}
          </div>

          {status === 'downloading' && (
            <div
              style={{
                width: '100%',
                height: '6px',
                borderRadius: '9999px',
                background: isDark ? 'rgba(148, 163, 184, 0.2)' : 'rgba(148, 163, 184, 0.25)',
                overflow: 'hidden'
              }}
            >
              <div
                style={{
                  width: `${percent}%`,
                  height: '100%',
                  borderRadius: '9999px',
                  background: 'linear-gradient(90deg, #0284C7 0%, #06B6D4 100%)',
                  transition: 'width 0.2s ease'
                }}
              />
            </div>
          )}
        </div>
      )}
    </>
  );
}
