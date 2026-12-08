import React, { useEffect } from 'react';
import { Trash2, AlertTriangle, CheckCircle2, LogOut, Power, KeyRound, X, Loader2 } from 'lucide-react';
import ModalBackdrop from './ModalBackdrop.jsx';

/**
 * Common Premium Confirmation Modal System
 * Provides unified confirmation dialogs for:
 * - Delete User / Delete Dashboard (DANGER - Red)
 * - Deactivate User (WARNING - Orange/Amber)
 * - Activate User (SUCCESS - Green)
 * - Logout / Reset Password / Rename (PRIMARY/INFO - Indigo/Blue)
 *
 * Full-screen backdrop dims complete viewport (including Navbar & Sidebar via portal).
 */
export default function ConfirmationModal({
  isOpen = true,
  onClose,
  onConfirm,
  title,
  description,
  details = null,
  note = null,
  type = 'danger', // 'danger' | 'warning' | 'success' | 'primary' | 'info'
  icon = null,
  cancelLabel = 'Cancel',
  confirmLabel,
  loadingText,
  isLoading = false,
  maxWidth = '440px',
  children = null
}) {
  // Escape key handler: only closes when not submitting
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !isLoading && onClose) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isLoading, onClose]);

  // Resolve visual variant styling
  const getVariantConfig = () => {
    switch (type) {
      case 'warning':
        return {
          iconBg: 'rgba(245, 158, 11, 0.14)',
          iconColor: '#F59E0B',
          iconShadow: '0 4px 14px rgba(245, 158, 11, 0.2)',
          defaultIcon: <Power size={26} />,
          btnGradient: 'linear-gradient(135deg, #F59E0B 0%, #D97706 100%)',
          btnShadow: '0 4px 14px rgba(245, 158, 11, 0.35)',
          defaultConfirmLabel: 'Confirm Warning',
          defaultLoadingText: 'Processing...'
        };
      case 'success':
        return {
          iconBg: 'rgba(16, 185, 129, 0.14)',
          iconColor: '#10B981',
          iconShadow: '0 4px 14px rgba(16, 185, 129, 0.2)',
          defaultIcon: <CheckCircle2 size={26} />,
          btnGradient: 'linear-gradient(135deg, #10B981 0%, #059669 100%)',
          btnShadow: '0 4px 14px rgba(16, 185, 129, 0.35)',
          defaultConfirmLabel: 'Confirm',
          defaultLoadingText: 'Activating...'
        };
      case 'primary':
      case 'info':
        return {
          iconBg: 'rgba(79, 70, 229, 0.14)',
          iconColor: '#4F46E5',
          iconShadow: '0 4px 14px rgba(79, 70, 229, 0.2)',
          defaultIcon: <LogOut size={26} />,
          btnGradient: 'linear-gradient(135deg, #4F46E5 0%, #4338CA 100%)',
          btnShadow: '0 4px 14px rgba(79, 70, 229, 0.35)',
          defaultConfirmLabel: 'Confirm',
          defaultLoadingText: 'Processing...'
        };
      case 'danger':
      default:
        return {
          iconBg: 'rgba(239, 68, 68, 0.12)',
          iconColor: '#EF4444',
          iconShadow: '0 4px 14px rgba(239, 68, 68, 0.2)',
          defaultIcon: <Trash2 size={26} />,
          btnGradient: 'linear-gradient(135deg, #EF4444 0%, #DC2626 100%)',
          btnShadow: '0 4px 14px rgba(239, 68, 68, 0.35)',
          defaultConfirmLabel: 'Delete',
          defaultLoadingText: 'Deleting...'
        };
    }
  };

  const config = getVariantConfig();
  const displayedIcon = icon || config.defaultIcon;
  const resolvedConfirmLabel = confirmLabel || config.defaultConfirmLabel;
  const resolvedLoadingText = loadingText || config.defaultLoadingText;

  return (
    <ModalBackdrop isOpen={isOpen} onClose={() => !isLoading && onClose && onClose()}>
      <div
        style={{
          background: 'var(--bg-card)',
          border: '1px solid var(--border-color)',
          borderRadius: '22px',
          width: '100%',
          maxWidth,
          padding: '30px 28px 24px',
          boxShadow: '0 25px 70px rgba(0, 0, 0, 0.35)',
          textAlign: 'center',
          position: 'relative',
          color: 'var(--text-primary)',
          boxSizing: 'border-box'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top-Right Close Button (X) */}
        <button
          type="button"
          onClick={() => !isLoading && onClose && onClose()}
          disabled={isLoading}
          aria-label="Close dialog"
          style={{
            position: 'absolute',
            top: '16px',
            right: '16px',
            background: 'var(--bg-input)',
            border: '1px solid var(--border-color)',
            color: 'var(--text-muted)',
            borderRadius: '8px',
            width: '30px',
            height: '30px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: isLoading ? 'not-allowed' : 'pointer',
            transition: 'all 0.15s ease'
          }}
        >
          <X size={16} />
        </button>

        {/* Action Icon Badge */}
        <div
          style={{
            width: '56px',
            height: '56px',
            borderRadius: '16px',
            background: config.iconBg,
            color: config.iconColor,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 16px',
            boxShadow: config.iconShadow
          }}
        >
          {displayedIcon}
        </div>

        {/* Dialog Title */}
        <h3
          style={{
            fontSize: '20px',
            fontWeight: 800,
            color: 'var(--text-primary)',
            margin: '0 0 8px 0',
            letterSpacing: '-0.3px',
            lineHeight: 1.25
          }}
        >
          {title}
        </h3>

        {/* Dialog Description */}
        {description && (
          <div
            style={{
              fontSize: '13.5px',
              color: 'var(--text-secondary)',
              lineHeight: 1.55,
              margin: '0 0 16px 0'
            }}
          >
            {description}
          </div>
        )}

        {/* Optional Structured Details Box (Username, PS No, Project Name, etc.) */}
        {details && (
          <div
            style={{
              background: 'var(--bg-input)',
              border: '1px solid var(--border-color)',
              borderRadius: '12px',
              padding: '12px 16px',
              marginBottom: '16px',
              textAlign: 'left',
              display: 'flex',
              flexDirection: 'column',
              gap: '6px'
            }}
          >
            {Array.isArray(details) ? (
              details.map((item, idx) => (
                <div
                  key={idx}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    fontSize: '13px'
                  }}
                >
                  <span style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>
                    {item.label}:
                  </span>
                  <span style={{ color: 'var(--text-primary)', fontWeight: 700 }}>
                    {item.value}
                  </span>
                </div>
              ))
            ) : (
              details
            )}
          </div>
        )}

        {/* Optional Sub-Note (e.g. "This action cannot be undone.") */}
        {note && (
          <p
            style={{
              fontSize: '12.5px',
              color: type === 'danger' ? '#EF4444' : 'var(--text-muted)',
              lineHeight: 1.45,
              margin: '0 0 20px 0',
              fontWeight: 500
            }}
          >
            {note}
          </p>
        )}

        {/* Optional Children Inputs (e.g. for rename or custom forms) */}
        {children && (
          <div style={{ marginBottom: '20px', textAlign: 'left' }}>
            {children}
          </div>
        )}

        {/* Action Button Controls */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginTop: '6px' }}>
          {/* Cancel Button */}
          <button
            type="button"
            disabled={isLoading}
            onClick={() => !isLoading && onClose && onClose()}
            style={{
              background: 'var(--bg-input)',
              border: '1px solid var(--border-color)',
              color: 'var(--text-primary)',
              borderRadius: '12px',
              padding: '11px 16px',
              fontSize: '13.5px',
              fontWeight: 600,
              cursor: isLoading ? 'not-allowed' : 'pointer',
              transition: 'background 0.15s ease'
            }}
          >
            {cancelLabel}
          </button>

          {/* Confirm Action Button */}
          <button
            type="button"
            disabled={isLoading}
            onClick={onConfirm}
            style={{
              background: config.btnGradient,
              border: 'none',
              color: '#FFFFFF',
              borderRadius: '12px',
              padding: '11px 16px',
              fontSize: '13.5px',
              fontWeight: 700,
              cursor: isLoading ? 'not-allowed' : 'pointer',
              boxShadow: config.btnShadow,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
              opacity: isLoading ? 0.8 : 1,
              transition: 'all 0.15s ease'
            }}
          >
            {isLoading ? (
              <>
                <Loader2 size={15} className="spin" />
                <span>{resolvedLoadingText}</span>
              </>
            ) : (
              <span>{resolvedConfirmLabel}</span>
            )}
          </button>
        </div>
      </div>
    </ModalBackdrop>
  );
}
