import React, { useState, useEffect } from 'react';
import { Bookmark, X, Save, Layers, FolderArchive, Filter, Loader2 } from 'lucide-react';
import ModalBackdrop from './ModalBackdrop.jsx';

export default function SaveDashboardModal({
  isOpen,
  onClose,
  onSave,
  projectName,
  loadedFiles,
  selectedFilters,
  isSaving
}) {
  const [dashboardName, setDashboardName] = useState('');

  useEffect(() => {
    if (isOpen) {
      setDashboardName(projectName ? `${projectName} Dashboard` : 'My Project Dashboard');
    }
  }, [isOpen, projectName]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!dashboardName.trim()) return;
    onSave(dashboardName.trim(), null);
  };

  const fileCount = loadedFiles?.length || 0;
  const filterCount = selectedFilters
    ? Object.values(selectedFilters).filter(v => Array.isArray(v) ? v.length > 0 : Boolean(v)).length
    : 0;

  return (
    <ModalBackdrop isOpen={isOpen} onClose={onClose}>
      <div
        style={{
          background: 'var(--bg-card)',
          border: '1px solid var(--border-color)',
          borderRadius: '24px',
          width: '100%',
          maxWidth: '460px',
          padding: '28px 28px 24px',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.35)',
          position: 'relative'
        }}
      >
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '18px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{
              width: '40px',
              height: '40px',
              borderRadius: '12px',
              background: 'rgba(59, 130, 246, 0.12)',
              color: 'var(--primary-blue)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <Bookmark size={20} />
            </div>
            <div>
              <h3 style={{ fontSize: '18px', fontWeight: 800, color: 'var(--text-primary)', margin: 0 }}>
                Save as Project Card
              </h3>
              
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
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

        <form onSubmit={handleSubmit}>
          {/* Dashboard Name Input */}
          <div style={{ marginBottom: '16px' }}>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '6px', textTransform: 'uppercase' }}>
              Dashboard / Card Name
            </label>
            <input
              type="text"
              required
              autoFocus
              value={dashboardName}
              onChange={(e) => setDashboardName(e.target.value)}
              placeholder="e.g. Unit-1 Final Scope Dashboard"
              style={{
                width: '100%',
                padding: '11px 14px',
                borderRadius: '10px',
                background: 'var(--bg-input)',
                border: '1.5px solid var(--border-color)',
                color: 'var(--text-primary)',
                fontSize: '14px',
                outline: 'none',
                boxSizing: 'border-box',
                transition: 'border-color 0.15s ease'
              }}
              onFocus={(e) => { e.currentTarget.style.borderColor = 'var(--primary-blue)'; }}
              onBlur={(e) => { e.currentTarget.style.borderColor = 'var(--border-color)'; }}
            />
          </div>

          {/* Project Information */}
          <div style={{ marginBottom: '20px' }}>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '6px', textTransform: 'uppercase' }}>
              Project Information
            </label>
            <div style={{
              background: 'var(--bg-input)',
              borderRadius: '12px',
              padding: '12px 14px',
              border: '1px solid var(--border-color)',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
              fontSize: '12px'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '5px' }}>
                  <Layers size={13} style={{ color: 'var(--primary-blue)' }} />
                  Target Project:
                </span>
                <strong style={{ color: 'var(--text-primary)' }}>{projectName}</strong>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '5px' }}>
                  <FolderArchive size={13} />
                  Excel Workbooks:
                </span>
                <strong style={{ color: 'var(--text-primary)' }}>{fileCount} {fileCount === 1 ? 'file' : 'files'}</strong>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '5px' }}>
                  <Filter size={13} />
                  Active Filters:
                </span>
                <strong style={{ color: filterCount > 0 ? 'var(--primary-blue)' : 'var(--text-secondary)' }}>
                  {filterCount > 0 ? `${filterCount} filter active` : 'Default (All Scope)'}
                </strong>
              </div>
            </div>
          </div>

          {/* Actions */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <button
              type="button"
              disabled={isSaving}
              onClick={onClose}
              style={{
                background: 'var(--bg-input)',
                border: '1px solid var(--border-color)',
                color: 'var(--text-primary)',
                borderRadius: '12px',
                padding: '11px',
                fontSize: '13.5px',
                fontWeight: 600,
                cursor: isSaving ? 'not-allowed' : 'pointer'
              }}
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={isSaving || !dashboardName.trim()}
              style={{
                background: 'var(--gradient-primary)',
                border: 'none',
                color: '#FFFFFF',
                borderRadius: '12px',
                padding: '11px',
                fontSize: '13.5px',
                fontWeight: 700,
                cursor: (isSaving || !dashboardName.trim()) ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
                boxShadow: '0 4px 14px rgba(59, 130, 246, 0.35)',
                opacity: (isSaving || !dashboardName.trim()) ? 0.7 : 1,
                transition: 'all 0.15s ease'
              }}
            >
              {isSaving ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  <span>Saving Dashboard...</span>
                </>
              ) : (
                <>
                  <Save size={16} />
                  <span>Save Card</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </ModalBackdrop>
  );
}
