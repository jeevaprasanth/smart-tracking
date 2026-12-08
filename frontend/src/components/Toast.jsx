import React, { useState, useEffect } from 'react';
import { CheckCircle2, AlertCircle, AlertTriangle, Info, Sparkles, X } from 'lucide-react';

/**
 * Toast Component
 * Compact top-right floating notification toast with automatic 3000ms dismiss,
 * smooth entry/exit animations, and manual close action.
 */
export default function Toast({ toast, onClose, duration = 3500 }) {
  const [isExiting, setIsExiting] = useState(false);

  useEffect(() => {
    if (!toast || !toast.message) return;

    setIsExiting(false);

    const timer = setTimeout(() => {
      handleClose();
    }, duration);

    return () => clearTimeout(timer);
  }, [toast?.id, toast?.message, duration]);

  if (!toast || !toast.message) return null;

  const handleClose = () => {
    setIsExiting(true);
    setTimeout(() => {
      if (onClose) onClose();
      setIsExiting(false);
    }, 220); // Matches toastSlideOut animation timing
  };

  const type = toast.type || 'info';

  const typeConfig = {
    welcome: {
      icon: Sparkles,
      color: '#06B6D4',
      bgIcon: 'rgba(6, 182, 212, 0.16)',
      borderColor: 'rgba(6, 182, 212, 0.40)',
      accentBorder: '#06B6D4'
    },
    success: {
      icon: CheckCircle2,
      color: '#10B981',
      bgIcon: 'rgba(16, 185, 129, 0.12)',
      borderColor: 'rgba(16, 185, 129, 0.25)',
      accentBorder: '#10B981'
    },
    error: {
      icon: AlertCircle,
      color: '#EF4444',
      bgIcon: 'rgba(239, 68, 68, 0.12)',
      borderColor: 'rgba(239, 68, 68, 0.25)',
      accentBorder: '#EF4444'
    },
    warning: {
      icon: AlertTriangle,
      color: '#F59E0B',
      bgIcon: 'rgba(245, 158, 11, 0.12)',
      borderColor: 'rgba(245, 158, 11, 0.25)',
      accentBorder: '#F59E0B'
    },
    info: {
      icon: Info,
      color: '#3B82F6',
      bgIcon: 'rgba(59, 130, 246, 0.12)',
      borderColor: 'rgba(59, 130, 246, 0.25)',
      accentBorder: '#3B82F6'
    }
  };

  const config = typeConfig[type] || typeConfig.info;
  const IconComponent = config.icon;

  return (
    <div
      className={isExiting ? 'toast-out' : 'toast-in'}
      style={{
        position: 'fixed',
        top: '20px',
        right: '20px',
        zIndex: 99999,
        maxWidth: '380px',
        minWidth: '300px',
        width: 'calc(100vw - 40px)',
        background: 'var(--bg-card)',
        border: '1px solid var(--border-color)',
        borderLeft: `4px solid ${config.accentBorder}`,
        borderRadius: '12px',
        padding: '12px 14px',
        boxShadow: '0 12px 30px -4px rgba(0, 0, 0, 0.15), 0 4px 10px -2px rgba(0, 0, 0, 0.08)',
        display: 'flex',
        alignItems: 'center',
        gap: '12px',
        pointerEvents: 'auto'
      }}
    >
      {/* Type Icon Badge */}
      <div style={{
        width: '32px',
        height: '32px',
        borderRadius: '8px',
        background: config.bgIcon,
        border: `1px solid ${config.borderColor}`,
        color: config.color,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0
      }}>
        <IconComponent size={18} />
      </div>

      {/* Message Text */}
      <div style={{
        flex: 1,
        fontSize: type === 'welcome' ? '14px' : '13px',
        fontWeight: type === 'welcome' ? 800 : 600,
        color: 'var(--text-primary)',
        lineHeight: 1.4,
        wordBreak: 'break-word',
        letterSpacing: type === 'welcome' ? '-0.2px' : 'normal'
      }}>
        {toast.message}
      </div>

      {/* Close (X) Button */}
      <button
        type="button"
        onClick={handleClose}
        title="Close notification"
        style={{
          background: 'transparent',
          border: 'none',
          color: 'var(--text-muted)',
          cursor: 'pointer',
          padding: '4px',
          borderRadius: '6px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
          transition: 'all 0.15s ease'
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.color = 'var(--text-primary)';
          e.currentTarget.style.background = 'var(--bg-hover)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.color = 'var(--text-muted)';
          e.currentTarget.style.background = 'transparent';
        }}
      >
        <X size={15} />
      </button>
    </div>
  );
}
