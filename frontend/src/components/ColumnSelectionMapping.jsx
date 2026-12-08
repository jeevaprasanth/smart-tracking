import React, { useState, useMemo } from 'react';
import {
  ArrowLeft, CheckSquare, Square, Search, AlertCircle, CheckCircle2,
  Table2, Sparkles, Layers, FileText, ArrowRight, Loader2, RotateCcw
} from 'lucide-react';

export default function ColumnSelectionMapping({
  fileName,
  sheetName = 'Main',
  availableColumns = [],
  logicalFields = [],
  initialMapping = {},
  onBack,
  onSubmit,
  isLoading = false
}) {
  const [searchTerm, setSearchTerm] = useState('');
  
  // All available column names
  const allColNames = useMemo(() => availableColumns.map(c => c.name), [availableColumns]);
  
  // Selected columns state (defaults to all columns initially)
  const [selectedColumns, setSelectedColumns] = useState(allColNames);
  
  // Column mapping state: { field_key: actual_header_name || '' }
  const [columnMapping, setColumnMapping] = useState(() => {
    const map = {};
    logicalFields.forEach(f => {
      map[f.key] = initialMapping[f.key] || '';
    });
    return map;
  });

  // Lookup map for sample values by column name
  const sampleValuesMap = useMemo(() => {
    const map = {};
    availableColumns.forEach(c => {
      map[c.name] = c.sample_values || [];
    });
    return map;
  }, [availableColumns]);

  // Filtered available columns based on search
  const filteredColumns = useMemo(() => {
    if (!searchTerm.trim()) return availableColumns;
    const term = searchTerm.toLowerCase().trim();
    return availableColumns.filter(c => c.name.toLowerCase().includes(term));
  }, [availableColumns, searchTerm]);

  // Toggle single column selection
  const handleToggleColumn = (colName) => {
    if (selectedColumns.includes(colName)) {
      setSelectedColumns(selectedColumns.filter(c => c !== colName));
    } else {
      setSelectedColumns([...selectedColumns, colName]);
    }
  };

  // Select all / clear all
  const handleSelectAll = () => setSelectedColumns(allColNames);
  const handleClearAll = () => setSelectedColumns([]);

  // Handle dropdown change for a logical field
  const handleMappingChange = (fieldKey, value) => {
    setColumnMapping(prev => ({
      ...prev,
      [fieldKey]: value || ''
    }));

    // Auto-select the mapped column in selectedColumns if not already selected
    if (value && !selectedColumns.includes(value)) {
      setSelectedColumns(prev => [...prev, value]);
    }
  };

  // Reset to auto-suggested mappings
  const handleResetToAutoMapping = () => {
    const map = {};
    logicalFields.forEach(f => {
      map[f.key] = initialMapping[f.key] || '';
    });
    setColumnMapping(map);
  };

  // Validate mandatory core fields
  // Mandatory core fields: unit_1, inch_dia, and at least one of (file_name, sheet_no)
  const requiredFields = useMemo(() => logicalFields.filter(f => f.required), [logicalFields]);
  
  const unmappedRequiredFields = useMemo(() => {
    return requiredFields.filter(f => !columnMapping[f.key] || !columnMapping[f.key].trim());
  }, [requiredFields, columnMapping]);

  const isValid = unmappedRequiredFields.length === 0;

  // Group logical fields
  const coreFields = useMemo(() => logicalFields.filter(f => f.group === 'Core'), [logicalFields]);
  const revisionFields = useMemo(() => logicalFields.filter(f => f.group === 'Revision'), [logicalFields]);
  const activityFields = useMemo(() => logicalFields.filter(f => f.group === 'Activities'), [logicalFields]);
  const detailFields = useMemo(() => logicalFields.filter(f => f.group === 'Details & Dates'), [logicalFields]);

  const handleSubmit = (e) => {
    e?.preventDefault();
    if (!isValid || isLoading) return;
    onSubmit(selectedColumns, columnMapping);
  };

  return (
    <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '22px' }}>
      
      {/* 1. Header Navigation Bar */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '12px'
      }}>
        <button
          type="button"
          onClick={onBack}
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
          <span>Back to Sheet Selection</span>
        </button>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: '12.5px', color: 'var(--text-muted)' }}>
            Workbook: <strong style={{ color: 'var(--text-primary)', fontFamily: 'var(--font-mono)' }}>{fileName}</strong>
          </span>
          <span style={{
            background: 'rgba(67, 85, 219, 0.1)',
            color: 'var(--primary-blue)',
            fontSize: '11.5px',
            fontWeight: 700,
            padding: '3px 8px',
            borderRadius: '6px'
          }}>
            Sheet: {sheetName}
          </span>
        </div>
      </div>

      {/* 2. Page Title Card */}
      <div style={{
        background: 'var(--gradient-hero)',
        borderRadius: '18px',
        padding: '22px 28px',
        color: '#FFFFFF',
        boxShadow: 'var(--shadow-lg)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '14px'
      }}>
        <div>
          <div style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.6px', opacity: 0.85, marginBottom: '4px' }}>
            STEP 3 OF 3: SOURCE SCHEMA CONFIGURATION
          </div>
          <h2 style={{ fontSize: '19px', fontWeight: 800, margin: '0 0 4px 0', letterSpacing: '-0.3px' }}>
            Select Dashboard Columns & Map Fields
          </h2>
          <p style={{ fontSize: '12.5px', opacity: 0.9, margin: 0 }}>
            Confirm which columns from <strong>{fileName}</strong> correspond to project analytics fields.
          </p>
        </div>

        <button
          type="button"
          onClick={handleResetToAutoMapping}
          style={{
            background: 'rgba(255, 255, 255, 0.18)',
            backdropFilter: 'blur(8px)',
            border: '1px solid rgba(255, 255, 255, 0.3)',
            color: '#FFFFFF',
            padding: '8px 14px',
            borderRadius: '9px',
            fontSize: '12px',
            fontWeight: 700,
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '6px'
          }}
          title="Reset mappings to auto-detected matches from current sheet"
        >
          <RotateCcw size={13} />
          <span>Auto-Map Exact Matches</span>
        </button>
      </div>

      {/* 3. Section 1: Available Excel Columns (Searchable Selector) */}
      <div style={{
        background: 'var(--bg-card)',
        border: '1px solid var(--border-color)',
        borderRadius: '16px',
        padding: '22px 26px',
        boxShadow: 'var(--shadow-card)'
      }}>
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '16px',
          flexWrap: 'wrap',
          gap: '12px'
        }}>
          <div>
            <h3 style={{ fontSize: '15px', fontWeight: 800, color: 'var(--text-primary)', margin: 0, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              Available Columns in Sheet ({availableColumns.length})
            </h3>
            <p style={{ fontSize: '12px', color: 'var(--text-muted)', margin: '2px 0 0 0' }}>
              Read directly from <strong>{sheetName}</strong> header row. Select columns for dashboard processing.
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            {/* Search Input */}
            <div style={{ position: 'relative' }}>
              <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search columns..."
                style={{
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border-color)',
                  color: 'var(--text-primary)',
                  padding: '6px 12px 6px 30px',
                  borderRadius: '8px',
                  fontSize: '12px',
                  outline: 'none',
                  width: '180px'
                }}
              />
            </div>

            <button
              type="button"
              onClick={handleSelectAll}
              style={{
                background: 'var(--bg-input)',
                border: '1px solid var(--border-color)',
                color: 'var(--text-primary)',
                padding: '6px 12px',
                borderRadius: '8px',
                fontSize: '11.5px',
                fontWeight: 600,
                cursor: 'pointer'
              }}
            >
              Select All
            </button>
            <button
              type="button"
              onClick={handleClearAll}
              style={{
                background: 'var(--bg-input)',
                border: '1px solid var(--border-color)',
                color: 'var(--text-secondary)',
                padding: '6px 12px',
                borderRadius: '8px',
                fontSize: '11.5px',
                fontWeight: 600,
                cursor: 'pointer'
              }}
            >
              Clear All
            </button>

            <span style={{
              background: 'rgba(67, 85, 219, 0.1)',
              color: 'var(--primary-blue)',
              fontSize: '12px',
              fontWeight: 700,
              padding: '4px 10px',
              borderRadius: '7px'
            }}>
              {selectedColumns.length} Selected
            </span>
          </div>
        </div>

        {/* Columns Grid with Sample Previews */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))',
          gap: '8px',
          maxHeight: '220px',
          overflowY: 'auto',
          paddingRight: '4px'
        }}>
          {filteredColumns.map(col => {
            const isChecked = selectedColumns.includes(col.name);
            const samples = col.sample_values || [];

            return (
              <div
                key={col.name}
                onClick={() => handleToggleColumn(col.name)}
                style={{
                  background: isChecked ? 'rgba(67, 85, 219, 0.08)' : 'var(--bg-input)',
                  border: isChecked ? '1.5px solid var(--primary-blue)' : '1px solid var(--border-color)',
                  borderRadius: '9px',
                  padding: '8px 12px',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '10px',
                  userSelect: 'none',
                  transition: 'all 0.15s ease'
                }}
              >
                {isChecked ? (
                  <CheckSquare size={16} style={{ color: 'var(--primary-blue)', flexShrink: 0 }} />
                ) : (
                  <Square size={16} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
                )}

                <div style={{ overflow: 'hidden', flex: 1 }}>
                  <div style={{ fontSize: '12.5px', fontWeight: 700, color: 'var(--text-primary)', fontFamily: 'var(--font-mono)' }} className="truncate">
                    {col.name}
                  </div>
                  {samples.length > 0 && (
                    <div style={{ fontSize: '10.5px', color: 'var(--text-muted)', marginTop: '2px' }} className="truncate">
                      Sample: {samples.join(', ')}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 4. Section 2: Column Mapping Interface */}
      <div style={{
        background: 'var(--bg-card)',
        border: '1px solid var(--border-color)',
        borderRadius: '16px',
        padding: '24px 28px',
        boxShadow: 'var(--shadow-card)'
      }}>
        <div style={{ marginBottom: '20px' }}>
          <h3 style={{ fontSize: '15px', fontWeight: 800, color: 'var(--text-primary)', margin: 0, textTransform: 'uppercase', letterSpacing: '0.5px' }}>
            Logical Field Mapping
          </h3>
          <p style={{ fontSize: '12px', color: 'var(--text-muted)', margin: '2px 0 0 0' }}>
            Match each logical dashboard field to the corresponding Excel column in the current workbook.
          </p>
        </div>

        {/* Validation Warning Alert if Required Fields are Unmapped */}
        {!isValid && (
          <div style={{
            background: 'rgba(239, 68, 68, 0.08)',
            border: '1px solid rgba(239, 68, 68, 0.3)',
            borderRadius: '10px',
            padding: '12px 16px',
            marginBottom: '20px',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            color: '#EF4444',
            fontSize: '12.5px'
          }}>
            <AlertCircle size={17} style={{ flexShrink: 0 }} />
            <div>
              <strong>Required Fields Incomplete:</strong> Please map{' '}
              <strong>{unmappedRequiredFields.map(f => f.label).join(', ')}</strong> before continuing.
            </div>
          </div>
        )}

        {/* Helper function to render mapping row */}
        {(() => {
          const renderFieldRow = (field) => {
            const mappedVal = columnMapping[field.key] || '';
            const sampleVals = mappedVal ? (sampleValuesMap[mappedVal] || []) : [];
            const isUnmappedReq = field.required && !mappedVal;

            return (
              <div
                key={field.key}
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'minmax(200px, 1.2fr) minmax(260px, 1.8fr)',
                  gap: '16px',
                  alignItems: 'center',
                  padding: '12px 14px',
                  background: isUnmappedReq ? 'rgba(239, 68, 68, 0.04)' : 'var(--bg-input)',
                  border: isUnmappedReq ? '1px solid rgba(239, 68, 68, 0.3)' : '1px solid var(--border-color)',
                  borderRadius: '10px',
                  marginBottom: '8px'
                }}
              >
                {/* Left: Field Label & Description */}
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontSize: '13px', fontWeight: 700, color: 'var(--text-primary)' }}>
                      {field.label}
                    </span>
                    {field.required ? (
                      <span style={{
                        background: 'rgba(239, 68, 68, 0.1)',
                        color: '#EF4444',
                        fontSize: '10px',
                        fontWeight: 700,
                        padding: '1px 6px',
                        borderRadius: '4px'
                      }}>
                        Required
                      </span>
                    ) : (
                      <span style={{
                        background: 'rgba(100, 116, 139, 0.1)',
                        color: 'var(--text-muted)',
                        fontSize: '10px',
                        fontWeight: 600,
                        padding: '1px 6px',
                        borderRadius: '4px'
                      }}>
                        Optional
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
                    {field.description}
                  </div>
                </div>

                {/* Right: Dropdown & Sample Preview */}
                <div>
                  <select
                    value={mappedVal}
                    onChange={(e) => handleMappingChange(field.key, e.target.value)}
                    style={{
                      width: '100%',
                      background: 'var(--bg-dropdown)',
                      border: isUnmappedReq ? '1.5px solid #EF4444' : '1px solid var(--border-dropdown)',
                      color: mappedVal ? 'var(--text-primary)' : 'var(--text-muted)',
                      padding: '8px 12px',
                      borderRadius: '8px',
                      fontSize: '12.5px',
                      fontFamily: 'var(--font-mono)',
                      outline: 'none',
                      cursor: 'pointer'
                    }}
                  >
                    <option value="">- Not Mapped -</option>
                    {availableColumns.map(col => (
                      <option key={col.name} value={col.name}>
                        {col.name}
                      </option>
                    ))}
                  </select>

                  {/* Sample Value Preview */}
                  {mappedVal && sampleVals.length > 0 && (
                    <div style={{
                      fontSize: '11px',
                      color: 'var(--text-secondary)',
                      marginTop: '4px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px'
                    }}>
                      <span style={{ color: 'var(--text-muted)' }}>Sample:</span>
                      <strong style={{ color: 'var(--primary-blue)', fontFamily: 'var(--font-mono)' }}>
                        {sampleVals.join(', ')}
                      </strong>
                    </div>
                  )}
                </div>
              </div>
            );
          };

          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
              {/* Group 1: Core Fields */}
              <div>
                <div style={{ fontSize: '12px', fontWeight: 800, color: 'var(--primary-blue)', textTransform: 'uppercase', letterSpacing: '0.6px', marginBottom: '10px' }}>
                  1. Required Core Fields
                </div>
                {coreFields.map(renderFieldRow)}
              </div>

              {/* Group 2: Revision & Scope */}
              <div>
                <div style={{ fontSize: '12px', fontWeight: 800, color: 'var(--primary-blue)', textTransform: 'uppercase', letterSpacing: '0.6px', marginBottom: '10px' }}>
                  2. Revision & Scope Fields
                </div>
                {revisionFields.map(renderFieldRow)}
              </div>

              {/* Group 3: Activity Progress Columns */}
              <div>
                <div style={{ fontSize: '12px', fontWeight: 800, color: 'var(--primary-blue)', textTransform: 'uppercase', letterSpacing: '0.6px', marginBottom: '10px' }}>
                  3. Activity Progress Columns
                </div>
                {activityFields.map(renderFieldRow)}
              </div>

              {/* Group 4: Supporting Details & Dates */}
              <div>
                <div style={{ fontSize: '12px', fontWeight: 800, color: 'var(--primary-blue)', textTransform: 'uppercase', letterSpacing: '0.6px', marginBottom: '10px' }}>
                  4. Supporting Details & Dates
                </div>
                {detailFields.map(renderFieldRow)}
              </div>
            </div>
          );
        })()}
      </div>

      {/* 5. Bottom Action Footer */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        background: 'var(--bg-card)',
        border: '1px solid var(--border-color)',
        borderRadius: '16px',
        padding: '18px 24px',
        boxShadow: 'var(--shadow-card)',
        flexWrap: 'wrap',
        gap: '14px'
      }}>
        <button
          type="button"
          onClick={onBack}
          style={{
            background: 'var(--bg-input)',
            border: '1px solid var(--border-color)',
            color: 'var(--text-secondary)',
            padding: '11px 20px',
            borderRadius: '10px',
            fontSize: '13.5px',
            fontWeight: 600,
            cursor: 'pointer'
          }}
        >
          Back
        </button>

        <button
          type="button"
          onClick={handleSubmit}
          disabled={!isValid || isLoading}
          style={{
            background: isValid && !isLoading ? 'var(--gradient-primary)' : 'var(--bg-input)',
            color: isValid && !isLoading ? '#FFFFFF' : 'var(--text-muted)',
            padding: '11px 28px',
            borderRadius: '10px',
            border: 'none',
            fontSize: '14px',
            fontWeight: 700,
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            cursor: (!isValid || isLoading) ? 'not-allowed' : 'pointer',
            opacity: (!isValid || isLoading) ? 0.6 : 1,
            boxShadow: isValid && !isLoading ? '0 4px 16px rgba(67, 85, 219, 0.35)' : 'none',
            transition: 'all 0.15s ease'
          }}
        >
          {isLoading ? (
            <>
              <Loader2 size={16} className="spin" />
              <span>Generating Dashboard...</span>
            </>
          ) : (
            <>
              <span>Create Dashboard</span>
              <ArrowRight size={16} />
            </>
          )}
        </button>
      </div>

    </div>
  );
}
