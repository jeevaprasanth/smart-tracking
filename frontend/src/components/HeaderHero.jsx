import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import {
  Folder, FolderSearch, FileSpreadsheet, CheckSquare, Square,
  Loader2, AlertCircle, AlertTriangle, FolderCheck, Check, RotateCcw, X, Layers,
  CheckCircle2, Sparkles, ArrowRight, ArrowLeft, Table2, FileText,
  PlusCircle, RefreshCw
} from 'lucide-react';
import Toast from './Toast.jsx';
import { formatISTDateTime } from '../utils/dateTime.js';
import { apiFetch } from '../config/api.js';

export default function HeaderHero({
  loadedFiles,
  totalRecords,
  onLoadFiles,
  onOpenDashboard,
  isLoading,
  activeProject,
  onBackToProjects,
  token,
  hasSavedProjects = false,
  onRegisterFolderModal,
  onStepChange,
  isAdmin = true,
  onRestrictedAction
}) {
  // Workflow step on Create Dashboard: 'startup' | 'files' | 'sheet' | 'preparing'
  const [currentStep, setCurrentStep] = useState('startup');

  // Double-click protection & in-flight state
  const [isCreatingDashboard, setIsCreatingDashboard] = useState(false);

  // Duplicate Project Dashboard Warning Modal state
  const [duplicateModal, setDuplicateModal] = useState({ isOpen: false, projectName: '', dashboardId: null });
  const [isDuplicateClosing, setIsDuplicateClosing] = useState(false);

  // Expose open folder modal handler to parent
  useEffect(() => {
    if (onRegisterFolderModal) {
      onRegisterFolderModal(handleOpenFolderModal);
    }
  }, [onRegisterFolderModal]);

  // Notify parent of step changes
  useEffect(() => {
    if (onStepChange) {
      onStepChange(currentStep);
    }
  }, [currentStep, onStepChange]);

  // Folder modal state
  const [isFolderModalOpen, setIsFolderModalOpen] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [folderPath, setFolderPath] = useState('');
  const [isScanning, setIsScanning] = useState(false);
  const [scanError, setScanError] = useState(null);

  // Scanned files & selection state
  const [foundFiles, setFoundFiles] = useState([]);
  const [selectedFilePaths, setSelectedFilePaths] = useState([]);

  // Sheet selection state
  const [availableSheets, setAvailableSheets] = useState(['Main']);
  const [selectedSheet, setSelectedSheet] = useState('Main');
  const [isLoadingSheets, setIsLoadingSheets] = useState(false);

  // Invalid Sheet Error Modal state
  const [sheetErrorModal, setSheetErrorModal] = useState({ isOpen: false, sheetName: '' });
  const [isSheetErrorClosing, setIsSheetErrorClosing] = useState(false);

  // Preparing / loading message state
  const [preparingMessage, setPreparingMessage] = useState('Processing selected Excel files...');

  // Toast notification state
  const [toast, setToast] = useState(null);

  const showToast = (message, type = 'success') => {
    setToast({ id: Date.now(), message, type });
  };

  // Open the Folder Path Modal
  const handleOpenFolderModal = () => {
    if (isAdmin === false) {
      if (onRestrictedAction) {
        onRestrictedAction();
      } else {
        showToast('Project folder selection and scanning are restricted to administrators. Regular users have view-only access.', 'info');
      }
      return;
    }
    setScanError(null);
    setIsClosing(false);
    setIsFolderModalOpen(true);
  };

  // Close Folder Path Modal (smooth animation out with backdrop fade)
  const handleCloseFolderModal = () => {
    if (isScanning) return;
    setIsClosing(true);
    setTimeout(() => {
      setIsFolderModalOpen(false);
      setIsClosing(false);
      setScanError(null);
    }, 220);
  };

  // Handle ESC key to close modal
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isFolderModalOpen && !isScanning) {
        handleCloseFolderModal();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isFolderModalOpen, isScanning]);

  // 1. Scan Folder
  const handleScanFolder = async (e) => {
    e?.preventDefault();
    if (isAdmin === false) {
      setScanError('Folder scanning and project creation are restricted to administrators.');
      return;
    }
    const cleanPath = folderPath.trim().replace(/^["']|["']$/g, '');
    
    if (!cleanPath) {
      setScanError('Please enter a valid folder path.');
      return;
    }

    setIsScanning(true);
    setScanError(null);

    try {
      const res = await apiFetch('/folder/scan', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ folder_path: cleanPath })
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.detail || 'Folder could not be found or is inaccessible.');
      }

      const files = json.files || [];
      if (files.length === 0) {
        throw new Error(`No supported Excel files (.xlsx, .xlsb, .xls) were found in '${cleanPath}'.`);
      }

      setFoundFiles(files);
      // Select all found files by default
      setSelectedFilePaths(files.map(f => f.file_path));
      
      // Auto-close the modal smoothly and transition to 'files' step on Create Dashboard page
      setIsClosing(true);
      setTimeout(() => {
        setIsFolderModalOpen(false);
        setIsClosing(false);
        setCurrentStep('files');
        showToast(`Found ${files.length} Excel ${files.length === 1 ? 'file' : 'files'} in folder.`, 'success');
      }, 220);
    } catch (err) {
      setScanError(err.message || 'Folder could not be found.');
    } finally {
      setIsScanning(false);
    }
  };

  // Single Excel file selection only (Auto-deselects previous file)
  const handleSelectFile = (path) => {
    if (selectedFilePaths.includes(path)) {
      setSelectedFilePaths([]);
    } else {
      setSelectedFilePaths([path]);
    }
  };

  // Clear single file selection
  const handleClearSelection = () => setSelectedFilePaths([]);

  // 2. Proceed to Sheet Selection
  const handleProceedToSheetSelection = async () => {
    if (selectedFilePaths.length !== 1) {
      showToast('Please select exactly one Excel workbook to proceed.', 'warning');
      return;
    }

    setIsLoadingSheets(true);
    try {
      const res = await apiFetch('/files/sheets', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify({ file_paths: selectedFilePaths })
      });
      const json = await res.json();
      if (res.ok && json.data) {
        const sheets = json.data.all_sheets || json.data.common_sheets || ['Main'];
        setAvailableSheets(sheets.length > 0 ? sheets : ['Main']);
        setSelectedSheet(json.data.recommended_sheet || (sheets.includes('Main') ? 'Main' : sheets[0]));
      } else {
        setAvailableSheets(['Main']);
        setSelectedSheet('Main');
      }
    } catch (e) {
      setAvailableSheets(['Main']);
      setSelectedSheet('Main');
    } finally {
      setIsLoadingSheets(false);
      setCurrentStep('sheet');
    }
  };

  const handleCloseSheetErrorModal = () => {
    setIsSheetErrorClosing(true);
    setTimeout(() => {
      setSheetErrorModal({ isOpen: false, sheetName: '' });
      setIsSheetErrorClosing(false);
    }, 180);
  };

  const handleCloseDuplicateModal = () => {
    setIsDuplicateClosing(true);
    setTimeout(() => {
      setDuplicateModal({ isOpen: false, projectName: '', dashboardId: null });
      setIsDuplicateClosing(false);
    }, 180);
  };

  const handleOpenExistingFromModal = () => {
    const targetId = duplicateModal.dashboardId;
    handleCloseDuplicateModal();
    if (onOpenDashboard && targetId) {
      onOpenDashboard({ id: targetId });
    }
  };

  // 3. Create Dashboard with selected sheet (with duplicate prevention & double-click protection)
  const handleCreateDashboard = async () => {
    if (selectedFilePaths.length !== 1) {
      showToast('Please select exactly one Excel workbook to create the dashboard.', 'warning');
      return;
    }
    if (isCreatingDashboard || isLoading) return;
    
    if (!selectedSheet) {
      showToast('Please select a target sheet to create the dashboard.', 'warning');
      return;
    }

    // Strict validation: Only 'Main' is allowed for dashboard creation
    const isMain = String(selectedSheet).trim().toLowerCase() === 'main';
    if (!isMain) {
      setSheetErrorModal({ isOpen: true, sheetName: selectedSheet });
      return;
    }

    setIsCreatingDashboard(true);

    // Fast pre-flight check: validate whether active saved dashboard already exists for this Unit-1 project
    try {
      const checkRes = await apiFetch('/dashboards/check-duplicate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          file_paths: selectedFilePaths,
          sheet_name: selectedSheet
        })
      });
      const checkJson = await checkRes.json();
      if (checkRes.status === 409 || checkJson.exists || checkJson.code === 'PROJECT_DASHBOARD_EXISTS') {
        setIsCreatingDashboard(false);
        setDuplicateModal({
          isOpen: true,
          projectName: checkJson.project_name || 'Current Project',
          dashboardId: checkJson.existing_dashboard_id || checkJson.data?.existing_dashboard_id || checkJson.existing_dashboard?.id
        });
        return;
      }
    } catch (checkErr) {
      if (checkErr.status === 409 || checkErr.code === 'PROJECT_DASHBOARD_EXISTS') {
        setIsCreatingDashboard(false);
        setDuplicateModal({
          isOpen: true,
          projectName: checkErr.project_name || 'Current Project',
          dashboardId: checkErr.existing_dashboard_id
        });
        return;
      }
      console.warn('Pre-flight duplicate check non-blocking error:', checkErr);
    }

    setCurrentStep('preparing');
    setPreparingMessage('Ingesting canonical Main sheet records and calculating Unit-1 InchDia scope...');

    try {
      await onLoadFiles(selectedFilePaths, null, null, folderPath, selectedSheet);
      showToast('Project Dashboard created successfully.', 'success');
    } catch (err) {
      setCurrentStep('sheet');
      if (err.status === 409 || err.code === 'PROJECT_DASHBOARD_EXISTS') {
        setDuplicateModal({
          isOpen: true,
          projectName: err.project_name || 'Current Project',
          dashboardId: err.existing_dashboard_id
        });
      } else {
        showToast(err.message || 'Error processing Excel files.', 'error');
      }
    } finally {
      setIsCreatingDashboard(false);
    }
  };

  // Safety: If loading is false and currentStep is 'preparing', return to 'sheet'
  useEffect(() => {
    if (!isLoading && currentStep === 'preparing') {
      const timer = setTimeout(() => {
        if (!isLoading && currentStep === 'preparing') {
          setCurrentStep('sheet');
        }
      }, 500);
      return () => clearTimeout(timer);
    }
  }, [isLoading, currentStep]);

  const isStartupHidden = currentStep === 'startup';

  return (
    <>
      {/* Floating Top-Right 3-Second Toast */}
      <Toast toast={toast} onClose={() => setToast(null)} />

      {!isStartupHidden && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px', position: 'relative' }}>
          {/* =========================================================================
              VIEW 1: STARTUP EMPTY STATE (Before Folder Scan)
              ========================================================================= */}
          {currentStep === 'startup' && (
        <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* Page Title & Subtitle */}
          <div>
            <h2 style={{ fontSize: '22px', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 4px 0', letterSpacing: '-0.3px' }}>
              Create Project Dashboard
            </h2>
            <p style={{ fontSize: '13.5px', color: 'var(--text-muted)', margin: 0 }}>
              Build a new engineering analytics dashboard from Excel project data.
            </p>
          </div>

          {/* Central Primary Action Panel */}
          <div style={{
            background: 'var(--bg-card)',
            border: '1.5px dashed var(--border-color)',
            borderRadius: '20px',
            padding: '42px 28px',
            textAlign: 'center',
            boxShadow: 'var(--shadow-card)',
            width: '100%',
            boxSizing: 'border-box'
          }}>
            <div style={{
              width: '64px',
              height: '64px',
              borderRadius: '18px',
              background: 'rgba(67, 85, 219, 0.1)',
              color: 'var(--primary-blue)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 16px',
              boxShadow: '0 6px 20px rgba(67, 85, 219, 0.12)'
            }}>
              <PlusCircle size={30} />
            </div>

            <h3 style={{ fontSize: '20px', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 6px 0', letterSpacing: '-0.3px' }}>
              Create Project Dashboard
            </h3>
            
            <p style={{ fontSize: '13.5px', color: 'var(--text-muted)', lineHeight: 1.5, margin: '0 auto 22px', maxWidth: '480px' }}>
              Select a project source folder and load an Excel <strong>Main</strong> sheet to generate interactive engineering analytics.
            </p>

            <button
              type="button"
              onClick={handleOpenFolderModal}
              style={{
                background: 'var(--gradient-primary)',
                color: '#FFFFFF',
                border: 'none',
                padding: '13px 28px',
                borderRadius: '12px',
                fontSize: '14px',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                boxShadow: '0 4px 16px rgba(67, 85, 219, 0.35)',
                transition: 'transform 0.15s ease'
              }}
              onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateY(-1px)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.transform = 'none'; }}
            >
              <FolderSearch size={18} />
              <span>Select Project Folder</span>
            </button>
          </div>
        </div>
      )}

      {/* =========================================================================
          VIEW 2: AVAILABLE EXCEL FILES (After Folder Scan)
          ========================================================================= */}
      {currentStep === 'files' && (
        <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* Top Hero Banner */}
          <div style={{
            background: 'var(--gradient-hero)',
            borderRadius: '20px',
            padding: '24px 30px',
            color: '#FFFFFF',
            boxShadow: 'var(--shadow-lg)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '16px'
          }}>
            <div>
              <div style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.6px', opacity: 0.85, marginBottom: '4px' }}>
                PROJECT SOURCE FOLDER
              </div>
              <h2 style={{ fontSize: '18px', fontWeight: 800, margin: '0 0 4px 0', fontFamily: 'var(--font-mono)' }}>
                {folderPath}
              </h2>
              <div style={{ fontSize: '12.5px', opacity: 0.9 }}>
                Found <strong>{foundFiles.length}</strong> supported Excel workbooks
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              {hasSavedProjects && (
                <button
                  type="button"
                  onClick={() => setCurrentStep('startup')}
                  style={{
                    background: 'rgba(255, 255, 255, 0.15)',
                    border: '1px solid rgba(255, 255, 255, 0.25)',
                    color: '#FFFFFF',
                    padding: '9px 16px',
                    borderRadius: '10px',
                    fontSize: '12.5px',
                    fontWeight: 600,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  <X size={14} />
                  <span>Cancel</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleOpenFolderModal}
                style={{
                  background: 'rgba(255, 255, 255, 0.2)',
                  backdropFilter: 'blur(8px)',
                  border: '1px solid rgba(255, 255, 255, 0.3)',
                  color: '#FFFFFF',
                  padding: '9px 16px',
                  borderRadius: '10px',
                  fontSize: '12.5px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px'
                }}
              >
                <RotateCcw size={14} />
                <span>Change Folder</span>
              </button>
            </div>
          </div>

          {/* Available Files Card */}
          <div style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border-color)',
            borderRadius: '18px',
            padding: '26px 30px',
            boxShadow: 'var(--shadow-card)'
          }}>
            {/* Header Controls */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: '18px',
              flexWrap: 'wrap',
              gap: '12px'
            }}>
              <div>
                <h3 style={{ fontSize: '16px', fontWeight: 800, color: 'var(--text-primary)', margin: 0, textTransform: 'uppercase', letterSpacing: '0.6px' }}>
                  Available Excel Files ({foundFiles.length})
                </h3>
                <p style={{ fontSize: '12.5px', color: 'var(--text-muted)', margin: '2px 0 0 0' }}>
                  Select one workbook to include in this engineering dashboard
                </p>
              </div>

              {/* Top-Right Control: Clear Selection ONLY (Select All completely removed) */}
              <div style={{ display: 'flex', alignItems: 'center' }}>
                <button
                  type="button"
                  onClick={handleClearSelection}
                  disabled={selectedFilePaths.length === 0}
                  style={{
                    background: 'var(--bg-input)',
                    border: '1px solid var(--border-color)',
                    color: selectedFilePaths.length === 0 ? 'var(--text-muted)' : 'var(--text-secondary)',
                    padding: '6px 14px',
                    borderRadius: '8px',
                    fontSize: '12px',
                    fontWeight: 600,
                    cursor: selectedFilePaths.length === 0 ? 'default' : 'pointer',
                    opacity: selectedFilePaths.length === 0 ? 0.5 : 1,
                    transition: 'all 0.15s ease'
                  }}
                >
                  Clear Selection
                </button>
              </div>
            </div>

            {/* Single-Select Radio Rows Grid */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))',
              gap: '10px',
              maxHeight: '320px',
              overflowY: 'auto',
              paddingRight: '4px',
              marginBottom: '20px'
            }}>
              {foundFiles.map((file) => {
                const isSelected = selectedFilePaths.includes(file.file_path);
                return (
                  <div
                    key={file.file_path}
                    onClick={() => handleSelectFile(file.file_path)}
                    style={{
                      background: isSelected ? 'rgba(67, 85, 219, 0.08)' : 'var(--bg-input)',
                      border: isSelected ? '1.5px solid var(--primary-blue)' : '1px solid var(--border-color)',
                      borderRadius: '11px',
                      padding: '11px 14px',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '12px',
                      userSelect: 'none',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    {/* Radio Button Indicator: ○ Not Selected, ● Selected */}
                    {isSelected ? (
                      <div style={{
                        width: '18px',
                        height: '18px',
                        borderRadius: '50%',
                        border: '2px solid var(--primary-blue)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                        background: 'transparent'
                      }}>
                        <div style={{
                          width: '8px',
                          height: '8px',
                          borderRadius: '50%',
                          background: 'var(--primary-blue)'
                        }} />
                      </div>
                    ) : (
                      <div style={{
                        width: '18px',
                        height: '18px',
                        borderRadius: '50%',
                        border: '2px solid var(--border-color)',
                        flexShrink: 0,
                        background: 'transparent'
                      }} />
                    )}

                    <div style={{ overflow: 'hidden', flex: 1 }}>
                      <div style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-primary)', fontFamily: 'var(--font-mono)' }} className="truncate">
                        {file.file_name}
                      </div>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
                        {file.file_size_mb} MB &bull; {file.extension.toUpperCase()} {file.modified_time && `• ${formatISTDateTime(file.modified_time)}`}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Footer Action */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingTop: '16px',
              borderTop: '1px solid var(--border-color)',
              flexWrap: 'wrap',
              gap: '12px'
            }}>
              {/* Counter: No File Selected vs 1 File Selected */}
              <span style={{
                background: selectedFilePaths.length === 1 ? 'rgba(67, 85, 219, 0.1)' : 'var(--bg-input)',
                color: selectedFilePaths.length === 1 ? 'var(--primary-blue)' : 'var(--text-muted)',
                fontSize: '12.5px',
                fontWeight: 700,
                padding: '5px 12px',
                borderRadius: '8px',
                border: '1px solid var(--border-color)',
                transition: 'all 0.15s ease'
              }}>
                {selectedFilePaths.length === 1 ? '1 File Selected' : 'No File Selected'}
              </span>

              {/* Continue Button: Enabled ONLY when exactly 1 file is selected */}
              <button
                type="button"
                onClick={handleProceedToSheetSelection}
                disabled={selectedFilePaths.length !== 1 || isLoadingSheets}
                style={{
                  background: 'var(--gradient-primary)',
                  color: '#FFFFFF',
                  padding: '11px 24px',
                  borderRadius: '11px',
                  border: 'none',
                  fontSize: '13.5px',
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  cursor: (selectedFilePaths.length !== 1 || isLoadingSheets) ? 'not-allowed' : 'pointer',
                  opacity: (selectedFilePaths.length !== 1 || isLoadingSheets) ? 0.6 : 1,
                  boxShadow: '0 4px 14px rgba(67, 85, 219, 0.35)'
                }}
              >
                {isLoadingSheets ? (
                  <>
                    <Loader2 size={16} className="spin" />
                    <span>Inspecting sheet...</span>
                  </>
                ) : (
                  <>
                    <span>Continue</span>
                    <ArrowRight size={16} />
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          VIEW 3: SHEET SELECTION (After File Selection)
          ========================================================================= */}
      {currentStep === 'sheet' && (
        <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          {/* Top Breadcrumb Header */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px'
          }}>
            <button
              type="button"
              onClick={() => setCurrentStep('files')}
              style={{
                background: 'var(--bg-card)',
                border: '1px solid var(--border-color)',
                color: 'var(--primary-blue)',
                padding: '8px 14px',
                borderRadius: '10px',
                fontSize: '12.5px',
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                cursor: 'pointer'
              }}
            >
              <ArrowLeft size={15} />
              <span>Back to File Selection</span>
            </button>

            <span style={{ fontSize: '12.5px', color: 'var(--text-muted)' }}>
              Source: <strong style={{ color: 'var(--text-secondary)' }}>{selectedFilePaths[0] ? selectedFilePaths[0].replace(/\\/g, '/').split('/').pop() : 'Selected workbook'}</strong> from <code style={{ fontFamily: 'var(--font-mono)' }}>{folderPath}</code>
            </span>
          </div>

          {/* Main Sheet Selection Card */}
          <div style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border-color)',
            borderRadius: '18px',
            padding: '28px 32px',
            boxShadow: 'var(--shadow-card)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '18px' }}>
              <div style={{
                background: 'rgba(67, 85, 219, 0.12)',
                color: 'var(--primary-blue)',
                padding: '8px',
                borderRadius: '10px'
              }}>
                <Table2 size={20} />
              </div>
              <div>
                <h3 style={{ fontSize: '16px', fontWeight: 800, color: 'var(--text-primary)', margin: 0, textTransform: 'uppercase', letterSpacing: '0.6px' }}>
                  Select Data Sheet
                </h3>
                
              </div>
            </div>

            {/* Available Sheets Radio Grid */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '22px' }}>
              {availableSheets.map((sheetName) => {
                const isSelected = selectedSheet.toLowerCase() === sheetName.toLowerCase();
                const isMain = sheetName.toLowerCase() === 'main';

                return (
                  <div
                    key={sheetName}
                    onClick={() => setSelectedSheet(sheetName)}
                    style={{
                      background: isSelected ? 'rgba(67, 85, 219, 0.08)' : 'var(--bg-input)',
                      border: isSelected ? '1.5px solid var(--primary-blue)' : '1px solid var(--border-color)',
                      borderRadius: '12px',
                      padding: '14px 18px',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <div style={{
                        width: '18px',
                        height: '18px',
                        borderRadius: '50%',
                        border: isSelected ? '5px solid var(--primary-blue)' : '2px solid var(--text-muted)',
                        background: '#FFFFFF',
                        transition: 'all 0.15s ease'
                      }} />
                      <div>
                        <div style={{ fontSize: '14px', fontWeight: 800, color: 'var(--text-primary)', fontFamily: 'var(--font-mono)' }}>
                          {sheetName}
                        </div>
                        <div style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '2px' }}>
                          {isMain ? '' : ''}
                        </div>
                      </div>
                    </div>

                    {isMain && (
                      <span style={{
                        background: 'rgba(16, 185, 129, 0.12)',
                        color: '#059669',
                        border: '1px solid rgba(16, 185, 129, 0.3)',
                        fontSize: '11px',
                        fontWeight: 700,
                        padding: '3px 10px',
                        borderRadius: '12px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '4px'
                      }}>
                        <CheckCircle2 size={12} />
                        <span>Required: Main</span>
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            

            {/* Action Footer */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '12px' }}>
              <button
                type="button"
                onClick={() => setCurrentStep('files')}
                style={{
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border-color)',
                  color: 'var(--text-secondary)',
                  padding: '11px 20px',
                  borderRadius: '11px',
                  fontSize: '13.5px',
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                Back
              </button>

              <button
                type="button"
                onClick={handleCreateDashboard}
                disabled={!selectedSheet || isLoading || isCreatingDashboard}
                style={{
                  background: 'linear-gradient(135deg, #10B981 0%, #059669 100%)',
                  color: '#FFFFFF',
                  padding: '11px 26px',
                  borderRadius: '11px',
                  border: 'none',
                  fontSize: '13.5px',
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  cursor: (!selectedSheet || isLoading || isCreatingDashboard) ? 'not-allowed' : 'pointer',
                  boxShadow: '0 4px 14px rgba(16, 185, 129, 0.35)',
                  opacity: (isCreatingDashboard || isLoading) ? 0.75 : 1,
                  transition: 'all 0.15s ease'
                }}
              >
                {isCreatingDashboard ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    <span>Creating Dashboard...</span>
                  </>
                ) : (
                  <>
                    <Sparkles size={16} />
                    <span>Create Dashboard</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          VIEW 4: PREPARING DASHBOARD STATE (During Load)
          ========================================================================= */}
      {(currentStep === 'preparing' || isLoading) && (
        <div className="fade-in" style={{
          background: 'var(--bg-card)',
          border: '1px solid var(--border-color)',
          borderRadius: '22px',
          padding: '60px 36px',
          textAlign: 'center',
          boxShadow: 'var(--shadow-card)',
          maxWidth: '640px',
          margin: '30px auto'
        }}>
          <div style={{
            width: '64px',
            height: '64px',
            borderRadius: '20px',
            background: 'rgba(67, 85, 219, 0.1)',
            color: 'var(--primary-blue)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 20px'
          }}>
            <Loader2 size={32} className="spin" />
          </div>

          <h3 style={{ fontSize: '20px', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 6px 0' }}>
            Preparing Project Dashboard
          </h3>
          <p style={{ fontSize: '13px', color: 'var(--text-muted)', margin: '0 0 24px 0' }}>
            {preparingMessage}
          </p>

          <div style={{
            background: 'var(--bg-input)',
            borderRadius: '12px',
            padding: '16px 20px',
            textAlign: 'left',
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
            fontSize: '12.5px',
            color: 'var(--text-muted)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#10B981' }}>
              <Check size={15} />
              <span>Source folder scanned: <strong>{folderPath}</strong></span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#10B981' }}>
              <Check size={15} />
              <span>Workbook selected: <strong>{selectedFilePaths[0]?.split(/[\\/]/).pop() || '1 Excel file'}</strong></span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#10B981' }}>
              <Check size={15} />
              <span>Target sheet selected: <strong>{selectedSheet || 'Main'}</strong></span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: 'var(--primary-blue)' }}>
              <Loader2 size={15} className="spin" />
              <span>Calculating InchDia scope &amp; project activity progress...</span>
            </div>
          </div>
        </div>
      )}
      </div>
      )}

      {/* =========================================================================
          CREATE PROJECT DASHBOARD / SELECT FOLDER MODAL (Exact Sign-Out Modal Design System via Portal)
          ========================================================================= */}
      {isFolderModalOpen && typeof document !== 'undefined' && createPortal(
        <div
          className={isClosing ? 'backdrop-fade-out' : 'backdrop-fade-in'}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0, 0, 0, 0.55)',
            backdropFilter: 'blur(4px)',
            WebkitBackdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9998,
            padding: '20px'
          }}
          onClick={handleCloseFolderModal}
        >
          <div
            className={isClosing ? 'popup-scale-out' : 'popup-scale-in'}
            style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border-color)',
              borderRadius: '24px',
              width: '100%',
              maxWidth: '460px',
              padding: '32px 28px 24px',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.35)',
              textAlign: 'center',
              position: 'relative',
              zIndex: 9999
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Centered Folder Search Icon (Matching Sign-Out Icon Shell & Glow) */}
            <div style={{
              width: '56px',
              height: '56px',
              borderRadius: '16px',
              background: 'rgba(67, 85, 219, 0.12)',
              color: 'var(--primary-blue)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 18px',
              boxShadow: '0 4px 14px rgba(67, 85, 219, 0.2)'
            }}>
              <FolderSearch size={26} />
            </div>

            {/* Modal Heading & Subtitle */}
            <h3 style={{ fontSize: '20px', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 8px 0' }}>
              Create Project Dashboard
            </h3>
            
            <p style={{ fontSize: '14px', color: 'var(--text-muted)', lineHeight: 1.5, margin: '0 0 22px 0' }}>
              Select the folder containing your project Excel files.
            </p>

            {/* Modal Form */}
            <form onSubmit={handleScanFolder} style={{ display: 'flex', flexDirection: 'column', textAlign: 'left' }}>
              <label style={{
                display: 'block',
                fontSize: '12.5px',
                fontWeight: 700,
                color: 'var(--text-secondary)',
                marginBottom: '6px'
              }}>
                Folder Path
              </label>

              <div
                style={{ position: 'relative' }}
                onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); }}
                onDrop={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                    const f = e.dataTransfer.files[0];
                    if (f.path) {
                      setFolderPath(f.path);
                      if (scanError) setScanError(null);
                    }
                  }
                }}
              >
                <Folder
                  size={18}
                  style={{
                    position: 'absolute',
                    left: '14px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: 'var(--text-muted)',
                    pointerEvents: 'none'
                  }}
                />
                <input
                  type="text"
                  value={folderPath}
                  onChange={(e) => {
                    setFolderPath(e.target.value);
                    if (scanError) setScanError(null);
                  }}
                  placeholder="e.g. D:\Projects\ISO Reports"
                  disabled={isScanning}
                  autoFocus
                  style={{
                    width: '100%',
                    height: '48px',
                    background: 'var(--bg-input)',
                    border: '1px solid var(--border-color)',
                    borderRadius: '12px',
                    padding: '0 90px 0 44px',
                    color: 'var(--text-primary)',
                    fontSize: '13.5px',
                    fontFamily: 'var(--font-mono)',
                    outline: 'none',
                    transition: 'border-color 0.15s ease, box-shadow 0.15s ease'
                  }}
                  onFocus={(e) => {
                    e.currentTarget.style.borderColor = 'var(--primary-blue)';
                    e.currentTarget.style.boxShadow = '0 0 0 3px rgba(67, 85, 219, 0.12)';
                  }}
                  onBlur={(e) => {
                    e.currentTarget.style.borderColor = 'var(--border-color)';
                    e.currentTarget.style.boxShadow = 'none';
                  }}
                />
                <button
                  type="button"
                  onClick={async () => {
                    if (typeof window !== 'undefined' && window.electronAPI?.openFolderDialog) {
                      const dir = await window.electronAPI.openFolderDialog();
                      if (dir) {
                        setFolderPath(dir);
                        if (scanError) setScanError(null);
                      }
                    }
                  }}
                  style={{
                    position: 'absolute',
                    right: '8px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'var(--primary-blue, #2563EB)',
                    color: '#FFFFFF',
                    border: 'none',
                    borderRadius: '8px',
                    padding: '6px 14px',
                    fontSize: '12.5px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    boxShadow: '0 2px 8px rgba(37, 99, 235, 0.35)'
                  }}
                >
                  Browse
                </button>
              </div>

              {/* Supported formats text */}
              <div style={{
                fontSize: '11.5px',
                color: 'var(--text-muted)',
                marginTop: '6px'
              }}>
                Supported: .xlsx, .xlsb, .xls
              </div>

              {/* Compact Inline Error if scan fails */}
              {scanError && (
                <div style={{
                  background: 'rgba(239, 68, 68, 0.08)',
                  border: '1px solid rgba(239, 68, 68, 0.25)',
                  borderRadius: '10px',
                  padding: '9px 12px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  color: '#EF4444',
                  fontSize: '12.5px',
                  marginTop: '12px'
                }}>
                  <AlertCircle size={15} style={{ flexShrink: 0 }} />
                  <span>{scanError}</span>
                </div>
              )}

              {/* Action Buttons (Matching Sign-Out Grid Layout & Height) */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '12px',
                marginTop: '22px'
              }}>
                <button
                  type="button"
                  onClick={handleCloseFolderModal}
                  disabled={isScanning}
                  style={{
                    background: 'var(--bg-input)',
                    border: '1px solid var(--border-color)',
                    color: 'var(--text-primary)',
                    borderRadius: '12px',
                    padding: '11px',
                    fontSize: '13.5px',
                    fontWeight: 600,
                    cursor: isScanning ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    transition: 'background 0.15s ease'
                  }}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={isScanning || !folderPath.trim()}
                  style={{
                    background: 'var(--gradient-primary)',
                    border: 'none',
                    color: '#FFFFFF',
                    borderRadius: '12px',
                    padding: '11px',
                    fontSize: '13.5px',
                    fontWeight: 700,
                    cursor: (isScanning || !folderPath.trim()) ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                    boxShadow: '0 4px 14px rgba(67, 85, 219, 0.35)',
                    opacity: (isScanning || !folderPath.trim()) ? 0.7 : 1,
                    transition: 'opacity 0.15s ease'
                  }}
                >
                  {isScanning ? (
                    <>
                      <Loader2 size={16} className="spin" />
                      <span>Scanning...</span>
                    </>
                  ) : (
                    <>
                      <FolderSearch size={16} />
                      <span>Scan Folder</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* =========================================================================
          INVALID SHEET ERROR MODAL (Matching CPSC Modal Design System via Portal)
          ========================================================================= */}
      {sheetErrorModal.isOpen && typeof document !== 'undefined' && createPortal(
        <div
          className={isSheetErrorClosing ? 'backdrop-fade-out' : 'backdrop-fade-in'}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0, 0, 0, 0.55)',
            backdropFilter: 'blur(4px)',
            WebkitBackdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9998,
            padding: '20px'
          }}
          onClick={handleCloseSheetErrorModal}
        >
          <div
            className={isSheetErrorClosing ? 'popup-scale-out' : 'popup-scale-in'}
            style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border-color)',
              borderRadius: '24px',
              width: '100%',
              maxWidth: '420px',
              padding: '32px 28px 24px',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.35)',
              textAlign: 'center',
              position: 'relative',
              zIndex: 9999
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Red Error Icon with subtle glow */}
            <div style={{
              width: '56px',
              height: '56px',
              borderRadius: '16px',
              background: 'rgba(239, 68, 68, 0.12)',
              color: '#EF4444',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 18px',
              boxShadow: '0 4px 14px rgba(239, 68, 68, 0.2)'
            }}>
              <AlertTriangle size={26} />
            </div>

            {/* Modal Heading & Dynamic Message */}
            <h3 style={{ fontSize: '20px', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 10px 0', letterSpacing: '-0.3px' }}>
              Invalid Sheet Selected
            </h3>

            <p style={{ fontSize: '13.5px', color: 'var(--text-muted)', lineHeight: 1.55, margin: '0 0 14px 0' }}>
              The selected sheet &ldquo;<strong style={{ color: 'var(--text-primary)', fontFamily: 'var(--font-mono)' }}>{sheetErrorModal.sheetName}</strong>&rdquo; is not supported. Please select the &lsquo;Main&rsquo; sheet to create the dashboard.
            </p>

            <div style={{
              background: 'var(--bg-input)',
              borderRadius: '10px',
              padding: '10px 14px',
              border: '1px solid var(--border-color)',
              fontSize: '12.5px',
              color: 'var(--text-secondary)',
              marginBottom: '22px',
              lineHeight: 1.4
            }}>
              Only the <strong>&ldquo;Main&rdquo;</strong> sheet can be used for project analytics.
            </div>

            {/* Clear OK Button */}
            <button
              type="button"
              onClick={handleCloseSheetErrorModal}
              style={{
                width: '100%',
                background: 'linear-gradient(135deg, #EF4444 0%, #DC2626 100%)',
                border: 'none',
                color: '#FFFFFF',
                borderRadius: '12px',
                padding: '12px',
                fontSize: '14px',
                fontWeight: 700,
                cursor: 'pointer',
                boxShadow: '0 4px 14px rgba(239, 68, 68, 0.35)',
                transition: 'opacity 0.15s ease'
              }}
              onMouseEnter={(e) => { e.currentTarget.style.opacity = '0.9'; }}
              onMouseLeave={(e) => { e.currentTarget.style.opacity = '1'; }}
            >
              OK
            </button>
          </div>
        </div>,
        document.body
      )}

      {/* =========================================================================
          DUPLICATE PROJECT DASHBOARD WARNING MODAL
          ========================================================================= */}
      {duplicateModal.isOpen && typeof document !== 'undefined' && createPortal(
        <div
          className={isDuplicateClosing ? 'backdrop-fade-out' : 'backdrop-fade-in'}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0, 0, 0, 0.65)',
            backdropFilter: 'blur(4px)',
            WebkitBackdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 9998,
            padding: '20px'
          }}
          onClick={handleCloseDuplicateModal}
        >
          <div
            className={isDuplicateClosing ? 'popup-scale-out' : 'popup-scale-in'}
            style={{
              background: 'var(--bg-card)',
              border: '1px solid var(--border-color)',
              borderRadius: '24px',
              width: '100%',
              maxWidth: '460px',
              padding: '32px 28px 24px',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.45)',
              textAlign: 'center',
              position: 'relative',
              zIndex: 9999
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Warning Icon with subtle glow */}
            <div style={{
              width: '56px',
              height: '56px',
              borderRadius: '16px',
              background: 'rgba(245, 158, 11, 0.14)',
              color: '#F59E0B',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 16px',
              boxShadow: '0 4px 14px rgba(245, 158, 11, 0.25)'
            }}>
              <AlertTriangle size={28} />
            </div>

            {/* Modal Heading & Project Message */}
            <h3 style={{ fontSize: '19px', fontWeight: 800, color: 'var(--text-primary)', margin: '0 0 10px 0', letterSpacing: '-0.3px' }}>
              ⚠️ Project Dashboard Already Exists
            </h3>

            <p style={{ fontSize: '13.5px', color: 'var(--text-muted)', lineHeight: 1.5, margin: '0 0 12px 0' }}>
              A <strong style={{ color: 'var(--text-primary)', fontWeight: 700 }}>{duplicateModal.projectName}</strong> dashboard has already been created by your account.
            </p>

            <div style={{
              background: 'rgba(67, 85, 219, 0.08)',
              borderRadius: '12px',
              padding: '12px 16px',
              border: '1.5px solid rgba(67, 85, 219, 0.25)',
              fontSize: '16px',
              fontWeight: 800,
              color: 'var(--primary-blue, #4355DB)',
              marginBottom: '14px',
              letterSpacing: '0.2px',
              fontFamily: 'var(--font-mono)'
            }}>
              {duplicateModal.projectName}
            </div>

            <p style={{ fontSize: '13px', color: 'var(--text-secondary)', lineHeight: 1.5, margin: '0 0 22px 0' }}>
              Please open the existing dashboard instead of creating a duplicate.
            </p>

            {/* Action Buttons: [ Cancel ] and [ Open Existing Dashboard ] */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1.35fr', gap: '10px' }}>
              <button
                type="button"
                onClick={handleCloseDuplicateModal}
                style={{
                  background: 'var(--bg-input, rgba(255, 255, 255, 0.06))',
                  border: '1px solid var(--border-color)',
                  color: 'var(--text-primary)',
                  borderRadius: '12px',
                  padding: '11px 16px',
                  fontSize: '13px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease'
                }}
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleOpenExistingFromModal}
                style={{
                  background: 'linear-gradient(135deg, #4355DB 0%, #3142B5 100%)',
                  border: 'none',
                  color: '#FFFFFF',
                  borderRadius: '12px',
                  padding: '11px 16px',
                  fontSize: '13px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  boxShadow: '0 4px 14px rgba(67, 85, 219, 0.35)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  transition: 'opacity 0.15s ease'
                }}
              >
                <ArrowRight size={15} />
                <span>Open Existing Dashboard</span>
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
