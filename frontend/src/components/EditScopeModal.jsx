import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Save, Edit2, RotateCcw, X, AlertCircle } from 'lucide-react';
import { formatIndianNumber, parseIndianNumber } from './CpscDashboardTable.jsx';

export default function EditScopeModal({
  isOpen,
  onClose,
  projectName,
  displayAgScope,
  displayUgScope,
  excelAgScope,
  excelUgScope,
  excelTotalScope,
  onSaveManualScope,
  onResetManualScope,
  theme = 'light'
}) {
  const [modalAgInput, setModalAgInput] = useState('');
  const [modalUgInput, setModalUgInput] = useState('');
  const [modalError, setModalError] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [shouldRender, setShouldRender] = useState(Boolean(isOpen));
  const [isClosing, setIsClosing] = useState(false);
  const closeTimerRef = useRef(null);

  useEffect(() => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (isOpen) {
      setShouldRender(true);
      setIsClosing(false);
    } else if (shouldRender) {
      setIsClosing(true);
      closeTimerRef.current = setTimeout(() => {
        setShouldRender(false);
        setIsClosing(false);
        closeTimerRef.current = null;
      }, 215);
    }
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, [isOpen]);

  // Initialize input fields when modal opens
  useEffect(() => {
    if (isOpen) {
      const initialAg = (displayAgScope !== null && displayAgScope !== undefined)
        ? Math.round(Number(displayAgScope)).toLocaleString('en-IN')
        : ((excelAgScope !== null && excelAgScope !== undefined) ? Math.round(Number(excelAgScope)).toLocaleString('en-IN') : '');
      const initialUg = (displayUgScope !== null && displayUgScope !== undefined)
        ? Math.round(Number(displayUgScope)).toLocaleString('en-IN')
        : ((excelUgScope !== null && excelUgScope !== undefined) ? Math.round(Number(excelUgScope)).toLocaleString('en-IN') : '');

      setModalAgInput(initialAg);
      setModalUgInput(initialUg);
      setModalError(null);
    }
  }, [isOpen, displayAgScope, displayUgScope, excelAgScope, excelUgScope]);

  // Escape key listener to close modal
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && onClose && !isSaving) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, isSaving]);

  // Prevent background scrolling while modal is open without modifying page layout or scrollbar width
  useEffect(() => {
    if (!isOpen) return;

    const handleWheel = (e) => {
      const modalScrollBody = document.getElementById('edit-scope-modal-scroll-body');
      if (modalScrollBody && modalScrollBody.contains(e.target)) {
        // Allow scrolling inside the modal form body if it has scrollable content
        return;
      }
      e.preventDefault();
    };

    window.addEventListener('wheel', handleWheel, { passive: false });
    return () => {
      window.removeEventListener('wheel', handleWheel);
    };
  }, [isOpen]);

  if (!shouldRender) return null;

  const handleModalAgChange = (e) => {
    const raw = e.target.value.replace(/[^0-9]/g, '');
    if (raw === '') {
      setModalAgInput('');
    } else {
      const n = parseInt(raw, 10);
      setModalAgInput(isNaN(n) ? '' : n.toLocaleString('en-IN'));
    }
    setModalError(null);
  };

  const handleModalUgChange = (e) => {
    const raw = e.target.value.replace(/[^0-9]/g, '');
    if (raw === '') {
      setModalUgInput('');
    } else {
      const n = parseInt(raw, 10);
      setModalUgInput(isNaN(n) ? '' : n.toLocaleString('en-IN'));
    }
    setModalError(null);
  };

  const handleSave = async (e) => {
    e?.preventDefault();
    const parsedAg = parseIndianNumber(modalAgInput);
    const parsedUg = parseIndianNumber(modalUgInput);

    if (
      isNaN(parsedAg) ||
      parsedAg < 0 ||
      isNaN(parsedUg) ||
      parsedUg < 0 ||
      (parsedAg === 0 && parsedUg === 0)
    ) {
      setModalError(
        'Please enter a valid numeric value for AG Scope and UG Scope (overall sum must be greater than 0).'
      );
      return;
    }

    setIsSaving(true);
    try {
      if (onSaveManualScope) {
        await onSaveManualScope(parsedAg, parsedUg);
      }
      onClose();
    } catch (err) {
      setModalError(err.message || 'Failed to save Scope.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetToExcelFields = (e) => {
    e?.preventDefault();
    if (excelAgScope !== null && excelAgScope !== undefined) {
      setModalAgInput(Math.round(Number(excelAgScope)).toLocaleString('en-IN'));
    }
    if (excelUgScope !== null && excelUgScope !== undefined) {
      setModalUgInput(Math.round(Number(excelUgScope)).toLocaleString('en-IN'));
    }
    setModalError(null);
  };

  const modalContent = (
    <div
      className={isClosing ? 'backdrop-fade-out' : 'backdrop-fade-in'}
      style={{
        position: 'fixed',
        inset: 0,
        width: '100vw',
        height: '100vh',
        backgroundColor: 'rgba(15, 23, 42, 0.70)',
        backdropFilter: 'blur(5px)',
        WebkitBackdropFilter: 'blur(5px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 99998,
        padding: '16px',
        boxSizing: 'border-box',
        overscrollBehavior: 'contain',
        pointerEvents: isClosing ? 'none' : 'auto'
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSaving) onClose();
      }}
    >
      <div
        className={isClosing ? 'ui-modal-panel-out' : 'ui-modal-panel-in'}
        style={{
          background: 'var(--bg-card, #1E293B)',
          color: 'var(--text-primary, #FFFFFF)',
          borderRadius: '16px',
          border: '1px solid var(--border-color, #334155)',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.75)',
          width: '100%',
          maxWidth: '490px',
          maxHeight: 'calc(100vh - 48px)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          position: 'relative',
          zIndex: 99999,
          margin: 'auto'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* ==================== 1. MODAL HEADER (STICKY AT TOP) ==================== */}
        <div
          style={{
            flexShrink: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '16px 22px',
            borderBottom: '1px solid var(--border-color, #334155)',
            background: 'rgba(6, 182, 212, 0.08)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                background: 'var(--gradient-primary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#FFFFFF',
                flexShrink: 0
              }}
            >
              <Edit2 size={16} />
            </div>
            <div>
              <h3
                style={{
                  margin: 0,
                  fontSize: '16.5px',
                  fontWeight: 700,
                  color: 'var(--text-primary, #FFFFFF)',
                  lineHeight: 1.2
                }}
              >
                Edit Project Scope
              </h3>
              <div style={{ fontSize: '12px', color: 'var(--text-muted, #94A3B8)', marginTop: '2px' }}>
                {projectName ? `Project: ${projectName}` : 'Configure project inch-dia scope'}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            style={{
              background: 'transparent',
              border: 'none',
              color: 'var(--text-muted, #94A3B8)',
              cursor: isSaving ? 'not-allowed' : 'pointer',
              padding: '6px',
              borderRadius: '6px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
            onMouseEnter={(e) => {
              if (!isSaving) e.currentTarget.style.color = 'var(--text-primary, #FFFFFF)';
            }}
            onMouseLeave={(e) => {
              if (!isSaving) e.currentTarget.style.color = 'var(--text-muted, #94A3B8)';
            }}
          >
            <X size={20} />
          </button>
        </div>

        {/* ==================== 2. MODAL FORM & BODY ==================== */}
        <form
          onSubmit={handleSave}
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            minHeight: 0,
            overflow: 'hidden'
          }}
        >
          {/* Scrollable Form Content */}
          <div
            id="edit-scope-modal-scroll-body"
            style={{
              flex: 1,
              overflowY: 'auto',
              padding: '20px 22px'
            }}
          >
            {modalError && (
              <div
                style={{
                  background: '#FEF2F2',
                  borderLeft: '4px solid #EF4444',
                  borderRadius: '6px',
                  padding: '10px 14px',
                  color: '#B91C1C',
                  fontSize: '12.5px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  marginBottom: '16px'
                }}
              >
                <AlertCircle size={16} style={{ flexShrink: 0 }} />
                <span>{modalError}</span>
              </div>
            )}

            {/* Editable Scope Input Fields */}
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: '14px',
                marginBottom: '18px'
              }}
            >
              <div>
                <label
                  style={{
                    display: 'block',
                    fontSize: '13px',
                    fontWeight: 600,
                    color: 'var(--text-secondary, #CBD5E1)',
                    marginBottom: '6px'
                  }}
                >
                  AG Scope
                </label>
                <input
                  type="text"
                  value={modalAgInput}
                  onChange={handleModalAgChange}
                  placeholder="e.g. 4,00,000"
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    padding: '10px 14px',
                    borderRadius: '8px',
                    border: '1px solid var(--border-color, #475569)',
                    background: 'var(--bg-input, #0F172A)',
                    color: '#0284C7',
                    fontSize: '14.5px',
                    fontWeight: 700,
                    outline: 'none'
                  }}
                  onFocus={(e) => {
                    e.target.style.borderColor = 'var(--accent-cyan, #06B6D4)';
                  }}
                  onBlur={(e) => {
                    e.target.style.borderColor = 'var(--border-color, #475569)';
                  }}
                />
              </div>

              <div>
                <label
                  style={{
                    display: 'block',
                    fontSize: '13px',
                    fontWeight: 600,
                    color: 'var(--text-secondary, #CBD5E1)',
                    marginBottom: '6px'
                  }}
                >
                  UG Scope
                </label>
                <input
                  type="text"
                  value={modalUgInput}
                  onChange={handleModalUgChange}
                  placeholder="e.g. 50,000"
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    padding: '10px 14px',
                    borderRadius: '8px',
                    border: '1px solid var(--border-color, #475569)',
                    background: 'var(--bg-input, #0F172A)',
                    color: '#059669',
                    fontSize: '14.5px',
                    fontWeight: 700,
                    outline: 'none'
                  }}
                  onFocus={(e) => {
                    e.target.style.borderColor = 'var(--accent-cyan, #06B6D4)';
                  }}
                  onBlur={(e) => {
                    e.target.style.borderColor = 'var(--border-color, #475569)';
                  }}
                />
              </div>
            </div>

            {/* Excel Source Values Reference Box */}
            <div
              style={{
                background: 'rgba(15, 23, 42, 0.45)',
                border: '1px solid var(--border-color, #334155)',
                borderRadius: '10px',
                padding: '12px 14px'
              }}
            >
              <div
                style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.5px',
                  color: 'var(--accent-cyan, #06B6D4)',
                  marginBottom: '8px'
                }}
              >
                Excel Source Values
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(3, 1fr)',
                  gap: '8px'
                }}
              >
                <div
                  style={{
                    background: 'var(--bg-input, #0F172A)',
                    padding: '8px 10px',
                    borderRadius: '6px',
                    textAlign: 'center'
                  }}
                >
                  <div
                    style={{
                      fontSize: '10.5px',
                      color: 'var(--text-muted, #94A3B8)',
                      marginBottom: '2px'
                    }}
                  >
                    Excel AG
                  </div>
                  <div
                    style={{
                      fontSize: '13px',
                      fontWeight: 700,
                      color: 'var(--text-primary, #FFFFFF)'
                    }}
                  >
                    {excelAgScope !== null && excelAgScope !== undefined
                      ? formatIndianNumber(excelAgScope)
                      : '-'}
                  </div>
                </div>
                <div
                  style={{
                    background: 'var(--bg-input, #0F172A)',
                    padding: '8px 10px',
                    borderRadius: '6px',
                    textAlign: 'center'
                  }}
                >
                  <div
                    style={{
                      fontSize: '10.5px',
                      color: 'var(--text-muted, #94A3B8)',
                      marginBottom: '2px'
                    }}
                  >
                    Excel UG
                  </div>
                  <div
                    style={{
                      fontSize: '13px',
                      fontWeight: 700,
                      color: 'var(--text-primary, #FFFFFF)'
                    }}
                  >
                    {excelUgScope !== null && excelUgScope !== undefined
                      ? formatIndianNumber(excelUgScope)
                      : '-'}
                  </div>
                </div>
                <div
                  style={{
                    background: 'var(--bg-input, #0F172A)',
                    padding: '8px 10px',
                    borderRadius: '6px',
                    textAlign: 'center'
                  }}
                >
                  <div
                    style={{
                      fontSize: '10.5px',
                      color: 'var(--text-muted, #94A3B8)',
                      marginBottom: '2px'
                    }}
                  >
                    Excel Overall
                  </div>
                  <div style={{ fontSize: '13px', fontWeight: 700, color: '#D97706' }}>
                    {excelTotalScope !== null && excelTotalScope !== undefined
                      ? formatIndianNumber(excelTotalScope)
                      : '-'}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* ==================== 3. MODAL ACTION BUTTONS (STICKY AT BOTTOM) ==================== */}
          <div
            style={{
              flexShrink: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '10px',
              flexWrap: 'wrap',
              padding: '14px 22px',
              borderTop: '1px solid var(--border-color, #334155)',
              background: 'var(--bg-card, #1E293B)'
            }}
          >
            <button
              type="button"
              onClick={handleResetToExcelFields}
              disabled={isSaving}
              style={{
                background: 'transparent',
                color: '#F59E0B',
                border: '1px solid #F59E0B',
                borderRadius: '8px',
                padding: '8px 14px',
                fontSize: '12px',
                fontWeight: 700,
                cursor: isSaving ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                opacity: isSaving ? 0.6 : 1,
                transition: 'all 0.2s ease'
              }}
              onMouseEnter={(e) => {
                if (!isSaving) e.currentTarget.style.background = 'rgba(245, 158, 11, 0.1)';
              }}
              onMouseLeave={(e) => {
                if (!isSaving) e.currentTarget.style.background = 'transparent';
              }}
            >
              <RotateCcw size={14} />
              <span>Reset to Excel Scope</span>
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <button
                type="button"
                onClick={onClose}
                disabled={isSaving}
                style={{
                  background: 'var(--bg-input, #0F172A)',
                  color: 'var(--text-muted, #94A3B8)',
                  border: '1px solid var(--border-color, #475569)',
                  borderRadius: '8px',
                  padding: '8px 16px',
                  fontSize: '13px',
                  fontWeight: 600,
                  cursor: isSaving ? 'not-allowed' : 'pointer'
                }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSaving}
                style={{
                  background: 'var(--gradient-primary)',
                  color: '#FFFFFF',
                  border: 'none',
                  borderRadius: '8px',
                  padding: '8px 20px',
                  fontSize: '13px',
                  fontWeight: 700,
                  cursor: isSaving ? 'not-allowed' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  boxShadow: '0 4px 14px rgba(6, 182, 212, 0.35)'
                }}
              >
                <Save size={15} />
                <span>{isSaving ? 'Saving...' : 'Save Scope'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );

  if (typeof document !== 'undefined') {
    return createPortal(modalContent, document.body);
  }

  return modalContent;
}
