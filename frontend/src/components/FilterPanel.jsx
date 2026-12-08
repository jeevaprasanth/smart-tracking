import React, { useState, useEffect } from 'react';
import {
  Filter, Search, RotateCcw, Check, X, CheckSquare, Square, ChevronDown, Hash,
  FileText, Tag, Activity, User, Calendar, CheckCircle2, SlidersHorizontal, Layers2, Sparkles
} from 'lucide-react';
import { getCurrentFormattedDate } from '../utils/dateTime.js';

export default function FilterPanel({
  filterOptions,
  selectedFilters,
  onUpdateFilters,
  onApplyFilters,
  onResetFilters,
  isLoading
}) {
  const [openDropdown, setOpenDropdown] = useState(null);
  const [searchQueries, setSearchQueries] = useState({});

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (!e.target.closest('.dropdown-container')) {
        setOpenDropdown(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSearchChange = (key, val) => {
    setSearchQueries(prev => ({ ...prev, [key]: val }));
  };

  const toggleMultiOption = (key, val) => {
    const current = selectedFilters[key] || [];
    const updated = current.includes(val)
      ? current.filter(v => v !== val)
      : [...current, val];
    onUpdateFilters(key, updated);
  };

  const handleSelectAll = (key, allOptions) => {
    onUpdateFilters(key, [...allOptions]);
  };

  const handleClearAll = (key) => {
    onUpdateFilters(key, []);
  };

  // Quick toggle for Revision Types (Fresh, Revision, Void, Deleted)
  const handleToggleRevisionType = (revType) => {
    if (revType === 'ALL') {
      onUpdateFilters('revision_types', []);
      return;
    }
    const current = selectedFilters.revision_types || [];
    const updated = current.includes(revType)
      ? current.filter(v => v !== revType)
      : [...current, revType];
    onUpdateFilters('revision_types', updated);
  };

  // Count total active filters
  let activeFilterCount = 0;
  [
    'revision_types', 'ag_ugs', 'field_markups', 'spoolgen_statuses', 'checking_statuses', 'ealps_statuses', 'issued_statuses'
  ].forEach(k => {
    if (selectedFilters[k] && selectedFilters[k].length > 0) activeFilterCount++;
  });

  // Standard multi-select dropdown renderer
  const renderMultiSelect = (key, label, icon, options = [], color = 'var(--primary-blue)') => {
    const isAvailable = Array.isArray(options) && options.length > 0;
    const selected = selectedFilters[key] || [];
    const searchVal = searchQueries[key] || '';
    const filteredOptions = (options || []).filter(opt =>
      String(opt).toLowerCase().includes(searchVal.toLowerCase())
    );
    const isOpen = isAvailable && openDropdown === key;

    return (
      <div className="dropdown-container" style={{ position: 'relative', zIndex: isOpen ? 1001 : 1 }}>
        <label style={{
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          fontSize: '12px',
          fontWeight: 600,
          color: isAvailable ? 'var(--text-secondary)' : 'var(--text-muted)',
          marginBottom: '6px'
        }}>
          {React.cloneElement(icon, { size: 13, style: { color: isAvailable ? color : 'var(--text-muted)' } })}
          <span>{label}</span>
          {!isAvailable && (
            <span style={{ fontSize: '10.5px', color: 'var(--text-muted)', fontWeight: 500 }}>
              (-)
            </span>
          )}
          {isAvailable && selected.length > 0 && (
            <span style={{ fontSize: '11px', color, fontWeight: 700 }}>
              ({selected.length})
            </span>
          )}
        </label>

        <div
          onClick={() => isAvailable && setOpenDropdown(isOpen ? null : key)}
          style={{
            background: isAvailable ? 'var(--bg-input)' : 'var(--bg-card)',
            border: isOpen ? '1.5px solid var(--border-focus)' : '1px solid var(--border-color)',
            borderRadius: '10px',
            padding: '8px 12px',
            fontSize: '13px',
            cursor: isAvailable ? 'pointer' : 'not-allowed',
            opacity: isAvailable ? 1 : 0.65,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            minHeight: '40px',
            transition: 'border-color 200ms ease, background-color 200ms ease, box-shadow 200ms ease',
            boxShadow: isOpen ? '0 0 0 2px rgba(6, 182, 212, 0.16)' : 'none'
          }}
          title={!isAvailable ? `${label} column is not present in the selected workbook (-)` : undefined}
        >
          <span style={{
            color: isAvailable ? (selected.length > 0 ? 'var(--text-primary)' : 'var(--text-muted)') : 'var(--text-muted)',
            fontWeight: isAvailable && selected.length > 0 ? 500 : 400,
            fontStyle: !isAvailable ? 'italic' : 'normal'
          }} className="truncate">
            {!isAvailable
              ? '-'
              : selected.length === 0
                ? `All ${label}s`
                : selected.length <= 2
                  ? selected.join(', ')
                  : `${selected.length} selected`}
          </span>
          <ChevronDown
            size={16}
            style={{
              color: 'var(--text-muted)',
              flexShrink: 0,
              opacity: isAvailable ? 1 : 0.4,
              transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)',
              transition: 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)'
            }}
          />
        </div>

        {isOpen && isAvailable && (
          <div className="filter-dropdown-menu" style={{
            position: 'absolute',
            top: '100%',
            left: 0,
            right: 0,
            zIndex: 1002,
            marginTop: '6px',
            background: 'var(--bg-dropdown)',
            border: '1px solid var(--border-dropdown)',
            borderRadius: '12px',
            boxShadow: 'var(--shadow-dropdown)',
            padding: '12px',
            maxHeight: '290px',
            display: 'flex',
            flexDirection: 'column',
            boxSizing: 'border-box'
          }}>
            {/* Search Input Field (100% Solid Opaque) */}
            <div style={{ position: 'relative', marginBottom: '8px' }}>
              <Search size={13} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
              <input
                type="text"
                value={searchVal}
                onChange={(e) => handleSearchChange(key, e.target.value)}
                placeholder={`Search ${label}...`}
                style={{
                  width: '100%',
                  background: 'var(--bg-dropdown-input)',
                  border: '1px solid var(--border-dropdown)',
                  borderRadius: '8px',
                  padding: '7px 10px 7px 30px',
                  fontSize: '12px',
                  color: 'var(--text-primary)',
                  boxSizing: 'border-box',
                  outline: 'none'
                }}
              />
            </div>

            {/* Select All / Clear All Solid Header */}
            <div className="filter-dropdown-header" style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '8px',
              padding: '6px 10px',
              borderRadius: '8px',
              background: 'var(--bg-dropdown-header)',
              border: '1px solid var(--border-dropdown)'
            }}>
              <button
                type="button"
                onClick={() => handleSelectAll(key, options)}
                style={{ fontSize: '11.5px', fontWeight: 700, color: 'var(--primary-blue)', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
              >
                Select All ({options.length})
              </button>
              <button
                type="button"
                onClick={() => handleClearAll(key)}
                style={{ fontSize: '11.5px', fontWeight: 600, color: 'var(--text-muted)', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
              >
                Clear All
              </button>
            </div>

            {/* Options list with solid option rows */}
            <div style={{ overflowY: 'auto', flex: 1, maxHeight: '170px', display: 'flex', flexDirection: 'column', gap: '2px' }}>
              {filteredOptions.length === 0 ? (
                <div style={{ padding: '12px', fontSize: '12px', color: 'var(--text-muted)', textAlign: 'center' }}>
                  No options match
                </div>
              ) : (
                filteredOptions.map((opt, i) => {
                  const isChecked = selected.includes(opt);
                  return (
                    <div
                      key={i}
                      onClick={() => toggleMultiOption(key, opt)}
                      className={`solid-dropdown-item ${isChecked ? 'is-selected' : ''}`}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                        padding: '7px 10px',
                        borderRadius: '7px',
                        cursor: 'pointer',
                        background: isChecked ? 'var(--bg-dropdown-selected)' : 'var(--bg-dropdown-item)',
                        fontSize: '12.5px',
                        userSelect: 'none',
                        transition: 'background-color 0.12s ease'
                      }}
                      onMouseEnter={(e) => {
                        if (!isChecked) e.currentTarget.style.background = 'var(--bg-dropdown-hover)';
                      }}
                      onMouseLeave={(e) => {
                        if (!isChecked) e.currentTarget.style.background = 'var(--bg-dropdown-item)';
                      }}
                    >
                      {isChecked ? (
                        <CheckSquare size={16} style={{ color: 'var(--primary-blue)', flexShrink: 0 }} />
                      ) : (
                        <Square size={16} style={{ color: '#94A3B8', fill: 'var(--bg-dropdown)', flexShrink: 0 }} />
                      )}
                      <span style={{
                        color: isChecked ? 'var(--primary-blue)' : 'var(--text-dropdown)',
                        fontWeight: isChecked ? 700 : 500
                      }} className="truncate">
                        {opt || '(Blank)'}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>
    );
  };

  const selectedRevTypes = selectedFilters.revision_types || [];
  const standardRevOptions = ['Fresh', 'Revision', 'Void', 'Deleted'];

  return (
    <div style={{
      position: 'relative',
      zIndex: 30,
      background: 'var(--bg-card)',
      border: '1px solid var(--border-color)',
      borderRadius: '18px',
      padding: '22px',
      boxShadow: 'var(--shadow-card)',
      marginBottom: '24px'
    }}>
      {/* Header & Controls */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: '18px',
        flexWrap: 'wrap',
        gap: '12px'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div className="colorful-icon-box colorful-icon-box-purple">
            <Filter size={20} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <h3 style={{ fontSize: '18px', fontWeight: 800, color: 'var(--text-primary)', margin: 0, letterSpacing: '-0.3px' }}>
                PROJECT SCOPE &amp; OVERVIEW
              </h3>
              {activeFilterCount > 0 && (
                <span style={{
                  background: 'var(--gradient-primary)',
                  color: '#FFFFFF',
                  borderRadius: '12px',
                  padding: '2px 9px',
                  fontSize: '11px',
                  fontWeight: 700
                }}>
                  {activeFilterCount} Active
                </span>
              )}
            </div>
            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: '12.5px',
              fontWeight: 600,
              color: 'var(--text-muted)',
              marginTop: '2px'
            }}>
              <Calendar size={13} style={{ color: 'var(--accent-cyan, #06B6D4)', flexShrink: 0 }} />
              <span>DATE: <strong style={{ color: 'var(--text-primary)', fontWeight: 700 }}>{getCurrentFormattedDate()}</strong></span>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <button
            type="button"
            onClick={onApplyFilters}
            disabled={isLoading}
            style={{
              background: 'var(--gradient-primary)',
              color: '#FFFFFF',
              borderRadius: '11px',
              padding: '9px 20px',
              fontSize: '13px',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              boxShadow: '0 4px 14px rgba(6, 182, 212, 0.35)',
              transition: 'transform 0.15s ease, box-shadow 0.15s ease',
              border: 'none',
              cursor: 'pointer'
            }}
            onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateY(-1px)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.transform = 'none'; }}
          >
            <Check size={15} />
            <span>Apply Filters</span>
          </button>

          <button
            type="button"
            onClick={onResetFilters}
            disabled={isLoading || activeFilterCount === 0}
            style={{
              background: 'var(--bg-input)',
              color: 'var(--text-secondary)',
              border: '1px solid var(--border-color)',
              borderRadius: '11px',
              padding: '9px 16px',
              fontSize: '13px',
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              cursor: (isLoading || activeFilterCount === 0) ? 'not-allowed' : 'pointer',
              transition: 'all 0.15s ease'
            }}
            title="Clear all filters"
          >
            <RotateCcw size={14} />
            <span>Reset</span>
          </button>
        </div>
      </div>

      {/* PROMINENT GLOBAL REVISION TYPE FILTER (Fresh, Revision, Void, Deleted) */}
      <div style={{
        background: 'var(--bg-input)',
        borderRadius: '12px',
        padding: '14px 18px',
        border: '1px solid var(--border-color)',
        marginBottom: '18px'
      }}>
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '8px',
          flexWrap: 'wrap',
          gap: '8px'
        }}>
          <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Sparkles size={14} style={{ color: 'var(--primary-blue)' }} />
            <span>ALL CATEGORIES</span>
          </span>

          <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
            {selectedRevTypes.length === 0 ? 'All Revision Types in Scope' : `${selectedRevTypes.join(' + ')} selected`}
          </span>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
          <button
            type="button"
            onClick={() => handleToggleRevisionType('ALL')}
            style={{
              background: selectedRevTypes.length === 0 ? 'var(--primary-blue)' : 'var(--bg-card)',
              color: selectedRevTypes.length === 0 ? '#FFFFFF' : 'var(--text-secondary)',
              border: '1px solid var(--border-color)',
              borderRadius: '8px',
              padding: '6px 14px',
              fontSize: '12px',
              fontWeight: 600,
              transition: 'all 0.15s ease'
            }}
          >
            All Types
          </button>

          {standardRevOptions.map((opt) => {
            const isSelected = selectedRevTypes.includes(opt);
            const colorMap = {
              'Fresh': { bg: 'rgba(16, 185, 129, 0.12)', border: '#10B981', text: '#059669' },
              'Revision': { bg: 'rgba(59, 130, 246, 0.12)', border: '#3B82F6', text: '#2563EB' },
              'Void': { bg: 'rgba(244, 63, 94, 0.12)', border: '#F43F5E', text: '#E11D48' },
              'Deleted': { bg: 'rgba(244, 63, 94, 0.12)', border: '#F43F5E', text: '#E11D48' }
            };
            const c = colorMap[opt] || { bg: 'var(--bg-active)', border: 'var(--primary-blue)', text: 'var(--primary-blue)' };

            return (
              <button
                key={opt}
                type="button"
                onClick={() => handleToggleRevisionType(opt)}
                style={{
                  background: isSelected ? c.border : c.bg,
                  color: isSelected ? '#FFFFFF' : c.text,
                  border: `1.5px solid ${c.border}`,
                  borderRadius: '8px',
                  padding: '6px 14px',
                  fontSize: '12px',
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                  transition: 'all 0.15s ease'
                }}
              >
                {isSelected && <Check size={13} />}
                <span>{opt}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Primary Dimension Filters Grid */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
        gap: '16px'
      }}>
        {/* AG / UG */}
        {renderMultiSelect('ag_ugs', 'AG / UG', <Layers2 />, filterOptions?.ag_ugs || [], '#3B82F6')}

        {/* Field Markup */}
        {renderMultiSelect('field_markups', 'Field Markup', <Tag />, filterOptions?.field_markups || [], '#8B5CF6')}

        {/* Spoolgen Status */}
        {renderMultiSelect('spoolgen_statuses', 'Spoolgen Status', <Activity />, filterOptions?.spoolgen_statuses || [], '#3B82F6')}

        {/* Checking Status */}
        {renderMultiSelect('checking_statuses', 'Checking Status', <CheckSquare />, filterOptions?.checking_statuses || [], '#D97706')}

        {/* EALPS Status */}
        {renderMultiSelect('ealps_statuses', 'eALPS Status', <CheckCircle2 />, filterOptions?.ealps_statuses || [], '#10B981')}

        {/* Issued Status */}
        {renderMultiSelect('issued_statuses', 'Issued Status', <CheckCircle2 />, filterOptions?.issued_statuses || [], '#8B5CF6')}
      </div>
    </div>
  );
}
