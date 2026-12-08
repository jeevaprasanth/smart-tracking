import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Users,
  CalendarRange,
  Calendar,
  RotateCcw,
  ArrowLeft,
  Search,
  CheckCircle2,
  BarChart3,
  Download,
  Loader2,
  Database,
  X,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Check
} from 'lucide-react';
import Toast from './Toast.jsx';
import {
  exportProductivitySummaryPdf,
  exportFieldMarkupVsSpoolgenPdf,
  exportPlanVsActualPdf,
  captureChartSvgToPng,
  captureFullProductivityChartToImage,
  generateProductivityA3Pdf,
  generateMonthlyProductivityPDF,
  formatExportDateTime
} from '../utils/productivityPdfExport.js';
import { apiFetch, getApiBase } from '../config/api.js';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Customized,
  ComposedChart,
  Line,
  Tooltip,
  Legend,
  LabelList
} from 'recharts';


export function formatCell(val) {
  if (val === undefined || val === null) return '-';
  const s = String(val).trim();
  if (!s || ['none', 'null', 'undefined', 'nan', '-', '--', '---', 'n/a', '(blank)'].includes(s.toLowerCase())) {
    return '-';
  }
  return s;
}

export function formatNumber(val, decimals = 0) {
  if (val === undefined || val === null || val === '') return '-';
  const s = String(val).trim().toLowerCase();
  if (['none', 'null', 'undefined', 'nan', '-', '--', '---', 'n/a', '(blank)'].includes(s)) return '-';
  const num = Number(val);
  if (isNaN(num)) return '-';
  if (num === 0) return '0';
  if (decimals === 0) {
    return Math.round(num).toLocaleString('en-IN');
  }
  if (Number.isInteger(num) && decimals <= 1) {
    return num.toLocaleString('en-IN');
  }
  return num.toLocaleString('en-IN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals
  });
}

const MONTH_NAMES_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTH_MAP = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
  jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11
};

export function parseDateString(str) {
  if (!str) return null;
  if (str instanceof Date && !isNaN(str.getTime())) return str;
  const s = String(str).trim();
  if (!s || ['none', 'null', 'nan', '-', ''].includes(s.toLowerCase())) return null;

  const dmyMatch = s.match(/^(\d{1,2})[-/ ]([A-Za-z]{3})[-/ ](\d{4})$/);
  if (dmyMatch) {
    const day = parseInt(dmyMatch[1], 10);
    const monStr = dmyMatch[2].toLowerCase();
    const year = parseInt(dmyMatch[3], 10);
    if (MONTH_MAP[monStr] !== undefined) {
      return new Date(year, MONTH_MAP[monStr], day);
    }
  }

  const isoMatch = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  if (isoMatch) {
    return new Date(parseInt(isoMatch[1], 10), parseInt(isoMatch[2], 10) - 1, parseInt(isoMatch[3], 10));
  }

  const dmyNumMatch = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmyNumMatch) {
    return new Date(parseInt(dmyNumMatch[3], 10), parseInt(dmyNumMatch[2], 10) - 1, parseInt(dmyNumMatch[1], 10));
  }

  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}

export function formatDateDDMMMYYYY(dateObj) {
  const d = parseDateString(dateObj);
  if (!d) return '';
  const day = String(d.getDate()).padStart(2, '0');
  const mon = MONTH_NAMES_SHORT[d.getMonth()];
  const yr = d.getFullYear();
  return `${day}-${mon}-${yr}`;
}

export function formatDateISO(dateObj) {
  const d = parseDateString(dateObj);
  if (!d) return '';
  const yr = d.getFullYear();
  const mon = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${yr}-${mon}-${day}`;
}

// Interactive Modern Calendar Picker Field (Navigating Year -> Month -> Day)
function DatePickerField({
  value,
  onChange,
  placeholder = 'Select Date',
  minDate = null,
  maxDate = null,
  isDark = false,
  compact = false
}) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef(null);

  const selectedDate = useMemo(() => parseDateString(value), [value]);

  const [viewYear, setViewYear] = useState(() => (selectedDate ? selectedDate.getFullYear() : new Date().getFullYear()));
  const [viewMonth, setViewMonth] = useState(() => (selectedDate ? selectedDate.getMonth() : new Date().getMonth()));

  // Sync view month/year when popover opens or value changes
  useEffect(() => {
    if (selectedDate) {
      setViewYear(selectedDate.getFullYear());
      setViewMonth(selectedDate.getMonth());
    }
  }, [selectedDate, isOpen]);

  // Close when clicked outside
  useEffect(() => {
    function handleClickOutside(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [isOpen]);

  const handlePrevMonth = (e) => {
    e.stopPropagation();
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear(y => y - 1);
    } else {
      setViewMonth(m => m - 1);
    }
  };

  const handleNextMonth = (e) => {
    e.stopPropagation();
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear(y => y + 1);
    } else {
      setViewMonth(m => m + 1);
    }
  };

  const handleSelectDay = (day) => {
    const d = new Date(viewYear, viewMonth, day);
    onChange(formatDateDDMMMYYYY(d));
    setIsOpen(false);
  };

  const handleSetToday = (e) => {
    e.stopPropagation();
    const today = new Date();
    onChange(formatDateDDMMMYYYY(today));
    setIsOpen(false);
  };

  // Calendar math
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const startDayOfWeek = new Date(viewYear, viewMonth, 1).getDay(); // 0 is Sunday
  const days = Array.from({ length: daysInMonth }, (_, i) => i + 1);

  // Year choices range: current year - 10 to current year + 10
  const currentCalYear = new Date().getFullYear();
  const yearOptions = useMemo(() => {
    const list = [];
    for (let y = currentCalYear - 8; y <= currentCalYear + 8; y++) {
      list.push(y);
    }
    if (!list.includes(viewYear)) list.push(viewYear);
    list.sort((a, b) => a - b);
    return list;
  }, [currentCalYear, viewYear]);

  const displayLabel = value || placeholder;

  return (
    <div ref={containerRef} style={{ position: 'relative', width: '100%' }}>
      {/* Trigger Input Button */}
      <button
        type="button"
        onClick={() => setIsOpen(prev => !prev)}
        style={{
          width: '100%',
          padding: compact ? '6px 10px' : '10px 14px',
          height: compact ? '34px' : 'auto',
          boxSizing: 'border-box',
          borderRadius: compact ? '8px' : '10px',
          border: isOpen
            ? '1.5px solid #2563EB'
            : (isDark ? '1px solid rgba(56, 189, 248, 0.35)' : '1px solid var(--border-color, #CBD5E1)'),
          background: isDark ? '#0A1E31' : 'var(--bg-dropdown, #FFFFFF)',
          color: value ? (isDark ? '#F1F5F9' : 'var(--text-primary)') : (isDark ? '#94A3B8' : 'var(--text-muted)'),
          fontSize: compact ? '12px' : '13.5px',
          fontWeight: 600,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          cursor: 'pointer',
          textAlign: 'left',
          boxShadow: isOpen ? '0 0 0 2px rgba(2, 136, 209, 0.25)' : (isDark ? '0 1px 3px rgba(0,0,0,0.35)' : '0 1px 2px rgba(0,0,0,0.06)'),
          transition: 'all 0.15s ease'
        }}
      >
        <span style={{ display: 'flex', alignItems: 'center', gap: '6px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          <Calendar size={compact ? 13 : 15} style={{ color: '#3B82F6', flexShrink: 0 }} />
          <span>{displayLabel}</span>
        </span>
        <ChevronDown
          size={compact ? 13 : 14}
          style={{
            color: isDark ? '#94A3B8' : 'var(--text-secondary)',
            transform: isOpen ? 'rotate(180deg)' : 'none',
            transition: 'transform 0.2s ease',
            flexShrink: 0
          }}
        />
      </button>

      {/* Popover Calendar (100% Solid Opaque) */}
      {isOpen && (
        <div
          className="ui-dropdown-enter"
          style={{
            position: 'absolute',
            top: 'calc(100% + 6px)',
            left: 0,
            width: '286px',
            background: isDark ? '#0B2033' : 'var(--bg-dropdown, #FFFFFF)',
            border: isDark ? '1px solid rgba(56, 189, 248, 0.35)' : '1px solid var(--border-dropdown)',
            borderRadius: '12px',
            boxShadow: isDark ? '0 12px 28px rgba(0, 0, 0, 0.75)' : 'var(--shadow-dropdown)',
            zIndex: 1050,
            padding: '12px',
            boxSizing: 'border-box'
          }}
        >
          {/* Header: Navigation & Month/Year Selectors */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: '10px',
            gap: '4px'
          }}>
            <button
              type="button"
              onClick={handlePrevMonth}
              title="Previous Month"
              style={{
                background: 'var(--bg-dropdown-item)',
                border: '1px solid var(--border-color)',
                borderRadius: '6px',
                padding: '4px 6px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                color: 'var(--text-primary)'
              }}
            >
              <ChevronLeft size={14} />
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <select
                value={viewMonth}
                onChange={(e) => setViewMonth(parseInt(e.target.value, 10))}
                style={{
                  padding: '3px 6px',
                  borderRadius: '6px',
                  border: '1px solid var(--border-color)',
                  background: 'var(--bg-dropdown)',
                  color: 'var(--text-primary)',
                  fontSize: '12.5px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  outline: 'none'
                }}
              >
                {MONTH_NAMES_SHORT.map((m, idx) => (
                  <option key={m} value={idx}>{m}</option>
                ))}
              </select>

              <select
                value={viewYear}
                onChange={(e) => setViewYear(parseInt(e.target.value, 10))}
                style={{
                  padding: '3px 6px',
                  borderRadius: '6px',
                  border: '1px solid var(--border-color)',
                  background: 'var(--bg-dropdown)',
                  color: 'var(--text-primary)',
                  fontSize: '12.5px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  outline: 'none'
                }}
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={handleNextMonth}
              title="Next Month"
              style={{
                background: 'var(--bg-dropdown-item)',
                border: '1px solid var(--border-color)',
                borderRadius: '6px',
                padding: '4px 6px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                color: 'var(--text-primary)'
              }}
            >
              <ChevronRight size={14} />
            </button>
          </div>

          {/* Weekday Names Header */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(7, 1fr)',
            gap: '2px',
            textAlign: 'center',
            marginBottom: '4px'
          }}>
            {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => (
              <span key={d} style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-secondary)' }}>
                {d}
              </span>
            ))}
          </div>

          {/* Days Grid */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(7, 1fr)',
            gap: '2px'
          }}>
            {Array.from({ length: startDayOfWeek }).map((_, i) => (
              <div key={`empty-${i}`} style={{ height: '30px' }} />
            ))}

            {days.map((day) => {
              const isSelected = Boolean(
                selectedDate &&
                selectedDate.getFullYear() === viewYear &&
                selectedDate.getMonth() === viewMonth &&
                selectedDate.getDate() === day
              );
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => handleSelectDay(day)}
                  style={{
                    height: '30px',
                    borderRadius: '6px',
                    border: 'none',
                    background: isSelected ? 'var(--primary-blue, #0288D1)' : 'transparent',
                    color: isSelected ? '#FFFFFF' : 'var(--text-primary)',
                    fontSize: '12px',
                    fontWeight: isSelected ? 800 : 500,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    transition: 'all 0.12s ease'
                  }}
                  onMouseEnter={(e) => {
                    if (!isSelected) {
                      e.currentTarget.style.background = 'var(--bg-dropdown-hover)';
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (!isSelected) {
                      e.currentTarget.style.background = 'transparent';
                    }
                  }}
                >
                  {day}
                </button>
              );
            })}
          </div>

          {/* Footer with Today & Close */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginTop: '10px',
            paddingTop: '8px',
            borderTop: '1px solid var(--border-color)'
          }}>
            <button
              type="button"
              onClick={handleSetToday}
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--primary-blue, #0288D1)',
                fontSize: '11.5px',
                fontWeight: 700,
                cursor: 'pointer',
                padding: '2px 6px'
              }}
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--text-secondary)',
                fontSize: '11.5px',
                fontWeight: 600,
                cursor: 'pointer',
                padding: '2px 6px'
              }}
            >
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// Unified Segmented Button matching Month Wise / User Wise styling
function SegmentedButton({
  active = false,
  onClick,
  children,
  isDark = false,
  title = '',
  style = {}
}) {
  const [isHovered, setIsHovered] = useState(false);

  // Active state: Blue/Indigo background, White text
  // Inactive state:
  //   Dark Mode: Dark Navy background (#0A1E31), Light text (#93C5FD), Blue border (rgba(56, 189, 248, 0.35))
  //   Light Mode: White (#FFFFFF) / light blue, Dark navy text (#0F2942), subtle border
  let bg = active ? '#2563EB' : (isDark ? '#0A1E31' : '#FFFFFF');
  let color = active ? '#FFFFFF' : (isDark ? '#93C5FD' : '#0F2942');
  let border = active
    ? (isDark ? '1px solid #3B82F6' : '1px solid #2563EB')
    : (isDark ? '1px solid rgba(56, 189, 248, 0.35)' : '1px solid rgba(148, 163, 184, 0.35)');

  if (!active && isHovered) {
    bg = isDark ? '#102A45' : '#F1F5F9';
    color = isDark ? '#E0F2FE' : '#0284C7';
    border = isDark ? '1px solid rgba(56, 189, 248, 0.6)' : '1px solid #93C5FD';
  }

  return (
    <button
      type="button"
      onClick={onClick}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      title={title}
      style={{
        height: '32px',
        padding: '0 11px',
        borderRadius: '7px',
        border,
        background: bg,
        color,
        fontWeight: 700,
        fontSize: '11.5px',
        letterSpacing: '0.2px',
        cursor: 'pointer',
        transition: 'all 0.15s ease',
        boxShadow: active
          ? '0 1px 4px rgba(37, 99, 235, 0.35)'
          : (isDark ? 'none' : '0 1px 2px rgba(0, 0, 0, 0.04)'),
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        whiteSpace: 'nowrap',
        userSelect: 'none',
        flexShrink: 0,
        ...style
      }}
    >
      {children}
    </button>
  );
}

// 100% Solid Opaque Dropdown for Local Chart Filters (Activity, Metric, Category)
function LocalSelectDropdown({
  label = '',
  value,
  options = [],
  onChange,
  isDark = false,
  minWidth = '140px'
}) {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef(null);

  useEffect(() => {
    function handleClickOutside(e) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [isOpen]);

  const selectedOption = options.find((o) => o.value === value) || options[0] || { label: value, value };

  return (
    <div ref={dropdownRef} style={{ position: 'relative', display: 'inline-block' }}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '8px',
          padding: '6px 12px',
          height: '34px',
          boxSizing: 'border-box',
          borderRadius: '8px',
          border: isOpen
            ? '1.5px solid #2563EB'
            : (isDark ? '1px solid rgba(56, 189, 248, 0.35)' : '1px solid var(--border-color, #CBD5E1)'),
          background: isDark ? '#0A1E31' : '#FFFFFF',
          color: isDark ? '#F1F5F9' : '#1E293B',
          fontSize: '12px',
          fontWeight: 700,
          cursor: 'pointer',
          minWidth,
          justifyContent: 'space-between',
          boxShadow: isDark ? '0 1px 3px rgba(0,0,0,0.35)' : '0 1px 2px rgba(0,0,0,0.06)',
          transition: 'all 0.15s ease'
        }}
      >
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {label && (
            <span style={{ color: isDark ? '#94A3B8' : '#64748B', fontWeight: 600, fontSize: '11px' }}>
              {label}:
            </span>
          )}
          {selectedOption?.color && (
            <span
              style={{
                width: '10px',
                height: '10px',
                borderRadius: '2.5px',
                background: selectedOption.color,
                display: 'inline-block',
                flexShrink: 0
              }}
            />
          )}
          <span>{selectedOption?.label}</span>
        </span>
        <ChevronDown
          size={13}
          style={{
            color: isDark ? '#94A3B8' : '#64748B',
            transform: isOpen ? 'rotate(180deg)' : 'none',
            transition: 'transform 0.15s ease',
            flexShrink: 0
          }}
        />
      </button>

      {isOpen && (
        <div
          className="ui-dropdown-enter"
          style={{
            position: 'absolute',
            top: 'calc(100% + 4px)',
            left: 0,
            minWidth: '100%',
            width: 'max-content',
            maxWidth: '280px',
            background: isDark ? '#0B2033' : '#FFFFFF',
            border: isDark ? '1px solid rgba(56, 189, 248, 0.35)' : '1px solid #CBD5E1',
            borderRadius: '10px',
            boxShadow: isDark
              ? '0 12px 28px rgba(0, 0, 0, 0.75), 0 0 0 1px rgba(56, 189, 248, 0.20)'
              : '0 10px 25px -5px rgba(0, 0, 0, 0.14), 0 8px 10px -6px rgba(0, 0, 0, 0.10)',
            zIndex: 1100,
            padding: '4px',
            boxSizing: 'border-box'
          }}
        >
          {options.map((opt) => {
            const isSelected = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  onChange(opt.value);
                  setIsOpen(false);
                }}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '8px',
                  padding: '7px 10px',
                  borderRadius: '6px',
                  border: 'none',
                  background: isSelected
                    ? (isDark ? 'rgba(56, 189, 248, 0.20)' : 'rgba(37, 99, 235, 0.10)')
                    : 'transparent',
                  color: isSelected
                    ? (isDark ? '#38BDF8' : '#2563EB')
                    : (isDark ? '#E2E8F0' : '#1E293B'),
                  fontSize: '12px',
                  fontWeight: isSelected ? 800 : 600,
                  cursor: 'pointer',
                  textAlign: 'left',
                  transition: 'background 0.12s ease'
                }}
                onMouseEnter={(e) => {
                  if (!isSelected) {
                    e.currentTarget.style.background = isDark ? 'rgba(255, 255, 255, 0.08)' : '#F1F5F9';
                  }
                }}
                onMouseLeave={(e) => {
                  if (!isSelected) {
                    e.currentTarget.style.background = 'transparent';
                  }
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                  {opt.color && (
                    <span
                      style={{
                        width: '10px',
                        height: '10px',
                        borderRadius: '2.5px',
                        background: opt.color,
                        display: 'inline-block',
                        flexShrink: 0
                      }}
                    />
                  )}
                  <span>{opt.label}</span>
                </span>
                {isSelected && (
                  <Check size={13} style={{ color: isDark ? '#38BDF8' : '#2563EB', flexShrink: 0 }} />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}



// 3D Stacked Rectangular Tower Metric Config (Master Design from Second Reference)
// Metric Identities: InchDia #EF5350 (Red), PCFs #9333EA (Purple), ISO Sheets #3B82F6 (Blue), Users #57B76A (Green)
export const TOWER_BLOCK_CONFIG = {
  inch_dia: {
    key: 'inch_dia',
    label: 'Sum of InchDia',
    frontGradId: 'tower-front-inchdia',
    sideGradId: 'tower-side-inchdia',
    topColor: '#FCA5A5',
    topStroke: '#FEE2E2',
    labelColor: '#DC2626',
    darkLabelColor: '#FCA5A5',
    baseColor: '#EF5350',
    minHeight: 20,
    maxHeight: 78
  },
  pcfs: {
    key: 'pcfs',
    label: 'No. of PCFs',
    frontGradId: 'tower-front-pcfs',
    sideGradId: 'tower-side-pcfs',
    topColor: '#C084FC',
    topStroke: '#E9D5FF',
    labelColor: '#7E22CE',
    darkLabelColor: '#D8B4FE',
    baseColor: '#9333EA',
    minHeight: 20,
    maxHeight: 70
  },
  sheets: {
    key: 'sheets',
    label: 'No. of ISO Sheets',
    frontGradId: 'tower-front-sheets',
    sideGradId: 'tower-side-sheets',
    topColor: '#93C5FD',
    topStroke: '#DBEAFE',
    labelColor: '#2563EB',
    darkLabelColor: '#93C5FD',
    baseColor: '#3B82F6',
    minHeight: 20,
    maxHeight: 70
  },
  users: {
    key: 'users',
    label: 'No. of Users',
    frontGradId: 'tower-front-users',
    sideGradId: 'tower-side-users',
    topColor: '#86EFAC',
    topStroke: '#DCFCE7',
    labelColor: '#16A34A',
    darkLabelColor: '#86EFAC',
    baseColor: '#57B76A',
    minHeight: 18,
    maxHeight: 48
  }
};

// Fixed Stacking Order from BOTTOM to TOP:
// 1. Sum of InchDia (Red / Coral)
// 2. No. of PCFs (Purple)
// 3. No. of ISO Sheets (Blue)
// 4. No. of Users (Green)
export const TOWER_STACK_ORDER = ['inch_dia', 'pcfs', 'sheets', 'users'];

export function computeSegmentHeight(val, maxVal, minH, maxH) {
  const n = Number(val);
  if (isNaN(n) || n <= 0) return 0;
  const ratio = Math.min(1, Math.max(0, n / (maxVal || 1)));
  return Math.round(minH + ratio * (maxH - minH));
}

// Custom 3D Stacked Rectangular Tower Shape Renderer (ONE Tower per Month / User)
function StackedTower3DShape(props) {
  const { x, y, width, height, payload, maxValues, isDark = false, metricFilter = 'all' } = props;
  const numX = Number(x);
  const numY = Number(y);
  const numW = Number(width);
  const numH = Number(height);

  if (isNaN(numX) || isNaN(numY) || isNaN(numW) || isNaN(numH)) {
    return null;
  }

  // Baseline where the tower stands (bottom of the bar slot)
  const yBase = numY + numH;

  // Tower width (bounded for balanced desktop & tablet presentation)
  const towerW = Math.min(54, Math.max(28, numW));
  const dx = Math.round(Math.max(4, Math.min(9, towerW * 0.20)));
  const dy = Math.round(Math.max(3, Math.min(7, towerW * 0.16)));
  const wf = towerW - dx; // Width of front face

  // Center tower horizontally within the slot
  const x1 = Math.round(numX + (numW - towerW) / 2);
  const x2 = x1 + wf;
  const x3 = x2 + dx;

  // Compute segment heights for active metrics
  const maxInchDia = maxValues?.inch_dia || 1;
  const maxPcfs = maxValues?.pcfs || 1;
  const maxSheets = maxValues?.sheets || 1;
  const maxUsers = maxValues?.users || 1;

  const isSolo = metricFilter && metricFilter !== 'all';
  const segHeights = {
    inch_dia: computeSegmentHeight(payload?.inch_dia, maxInchDia, isSolo ? 28 : 20, isSolo ? 95 : 78),
    pcfs: computeSegmentHeight(payload?.pcfs, maxPcfs, isSolo ? 28 : 20, isSolo ? 95 : 70),
    sheets: computeSegmentHeight(payload?.sheets, maxSheets, isSolo ? 28 : 20, isSolo ? 95 : 70),
    users: computeSegmentHeight(payload?.users, maxUsers, isSolo ? 28 : 18, isSolo ? 95 : 48)
  };

  const gap = 3; // 3px subtle separation between stacked 3D blocks

  // Calculate stacked block positions from bottom to top
  let currentY = yBase;
  const blocks = [];

  const activeMetrics = isSolo
    ? TOWER_STACK_ORDER.filter(m => m === metricFilter)
    : TOWER_STACK_ORDER;

  for (const metric of activeMetrics) {
    const rawVal = payload?.[metric];
    const n = Number(rawVal);
    const segH = segHeights[metric];

    if (!isNaN(n) && n > 0 && segH > 0) {
      const yBottom = currentY;
      const yTop = yBottom - segH;
      blocks.push({
        metric,
        config: TOWER_BLOCK_CONFIG[metric],
        rawVal: n,
        yBottom,
        yTop,
        segH
      });
      // Advance upward for next block with subtle separation gap
      currentY = yTop - gap;
    }
  }

  if (blocks.length === 0) {
    return null;
  }

  return (
    <g className="stacked-tower-group" style={{ cursor: 'default' }}>
      {/* 1. Base Ground Shadow beneath the tower */}
      <polygon
        points={`${x1 - 2},${yBase + 1} ${x2 + 2},${yBase + 1} ${x3 + 3},${yBase - dy + 1} ${x3 + 5},${yBase - dy + 4} ${x1 - 1},${yBase + 4}`}
        fill={isDark ? 'rgba(0, 0, 0, 0.45)' : 'rgba(15, 23, 42, 0.09)'}
        pointerEvents="none"
      />

      {/* 2. Stacked 3D Rectangular Blocks (rendered from bottom to top) */}
      {blocks.map((block) => {
        const { metric, config, rawVal, yBottom, yTop, segH } = block;

        // Coordinates for this 3D block
        const yTopBack = yTop - dy;
        const yBottomBack = yBottom - dy;

        // Format actual source value for display (zero fake percentages)
        let displayVal = '-';
        if (rawVal >= 1000000) {
          displayVal = (rawVal / 1000000).toFixed(1).replace(/\.0$/, '') + 'M';
        } else if (rawVal >= 100000) {
          displayVal = (rawVal / 1000).toFixed(0) + 'k';
        } else if (rawVal >= 10000) {
          displayVal = (rawVal / 1000).toFixed(1) + 'k';
        } else if (metric === 'inch_dia') {
          displayVal = formatNumber(rawVal, rawVal % 1 !== 0 ? 1 : 0);
        } else {
          displayVal = formatNumber(rawVal, 0);
        }

        const isTall = segH >= 22 && wf >= 22;

        return (
          <g key={metric} className={`tower-3d-segment tower-segment-${metric}`}>
            {/* Front Face: Main Metric Color Gradient */}
            <polygon
              points={`${x1},${yTop} ${x2},${yTop} ${x2},${yBottom} ${x1},${yBottom}`}
              fill={`url(#${config.frontGradId})`}
              stroke={isDark ? 'rgba(0, 0, 0, 0.35)' : 'rgba(0, 0, 0, 0.10)'}
              strokeWidth={0.5}
            />

            {/* Subtle Specular Sheen across top of front face */}
            <rect
              x={x1}
              y={yTop}
              width={wf}
              height={Math.min(segH * 0.35, 12)}
              fill="url(#tower-block-sheen)"
              pointerEvents="none"
            />

            {/* 3D Side Face (Perspective depth with darker gradient) */}
            <polygon
              points={`${x2},${yTop} ${x3},${yTopBack} ${x3},${yBottomBack} ${x2},${yBottom}`}
              fill={`url(#${config.sideGradId})`}
              stroke={isDark ? 'rgba(0, 0, 0, 0.40)' : 'rgba(0, 0, 0, 0.18)'}
              strokeWidth={0.5}
            />

            {/* 3D Top Face (Lighter shade with sharp clean edges) */}
            <polygon
              points={`${x1},${yTop} ${x1 + dx},${yTopBack} ${x3},${yTopBack} ${x2},${yTop}`}
              fill={config.topColor}
              stroke={config.topStroke}
              strokeWidth={0.7}
              pointerEvents="none"
            />

            {/* Sharp Specular Crest Highlight Line along front-top edge */}
            <line
              x1={x1}
              y1={yTop}
              x2={x2}
              y2={yTop}
              stroke="rgba(255, 255, 255, 0.75)"
              strokeWidth={0.8}
              pointerEvents="none"
            />

            {/* Corner Ridge Line between front face and side face */}
            <line
              x1={x2}
              y1={yTop}
              x2={x2}
              y2={yBottom}
              stroke="rgba(255, 255, 255, 0.40)"
              strokeWidth={0.7}
              pointerEvents="none"
            />

            {/* Actual Numeric Source Value Label */}
            {isTall ? (
              <text
                x={x1 + wf / 2}
                y={yTop + segH / 2 + 4}
                textAnchor="middle"
                fill="#FFFFFF"
                fontSize={wf < 32 ? 9.5 : 10.5}
                fontWeight={900}
                style={{ textShadow: '0 1px 2px rgba(0, 0, 0, 0.85)' }}
                pointerEvents="none"
              >
                {displayVal}
              </text>
            ) : (
              <text
                x={x1 + wf / 2}
                y={yTop + segH / 2 + 3.5}
                textAnchor="middle"
                fill={isDark ? (config.darkLabelColor || '#FFFFFF') : '#FFFFFF'}
                fontSize={9}
                fontWeight={900}
                style={{ textShadow: isDark ? '0 1px 3px rgba(0, 0, 0, 0.95)' : '0 1px 2px rgba(0, 0, 0, 0.85)' }}
                pointerEvents="none"
              >
                {displayVal}
              </text>
            )}
          </g>
        );
      })}
    </g>
  );
}

export const USER_PRODUCTIVITY_ACTIVITIES = [
  { id: 'rel', label: 'Engg Released ISO', color: '#10B981', gradientStart: '#34D399' },
  { id: 'fmr', label: 'Field Markup Received From Site', color: '#F97316', gradientStart: '#FB923C' },
  { id: 'spoolgen', label: 'Spooling ISO Completed', color: '#06B6D4', gradientStart: '#22D3EE' },
  { id: 'checking', label: 'Spoolgen ISO Checking', color: '#8B5CF6', gradientStart: '#A78BFA' },
  { id: 'ealps', label: 'eALPS Uploading', color: '#0284C7', gradientStart: '#38BDF8' },
  { id: 'issued', label: 'Spoolgen ISO Release To Site', color: '#3B82F6', gradientStart: '#60A5FA' }
];

const FMR_CHART_ACTIVITIES = USER_PRODUCTIVITY_ACTIVITIES;

// High-performance module-level LRU caches that persist across component remounts & tab switching
const globalProductivityCache = new Map();
const globalFmrVsSpoolgenCache = new Map();
const MAX_GLOBAL_CACHE_LIMIT = 150;

function setGlobalCache(map, key, val) {
  if (!key || !val) return;
  if (map.size >= MAX_GLOBAL_CACHE_LIMIT) {
    const oldest = map.keys().next().value;
    map.delete(oldest);
  }
  map.set(key, val);
}

export default function UserProductivityDashboard({
  projectName,
  dashboardId = null,
  authToken,
  apiBase = getApiBase(),
  savedFilters = null,
  onSaveFilters = null,
  onNavigateBack = null,
  refreshTrigger = 0,
  isVisible = false,
  showToast = null,
  theme = null
}) {
  const [activeTheme, setActiveTheme] = useState(() => {
    return theme || (typeof document !== 'undefined' ? document.documentElement.getAttribute('data-theme') : 'light') || 'light';
  });

  useEffect(() => {
    if (theme) {
      setActiveTheme(theme);
    }
    const updateThemeFromDom = () => {
      if (typeof document !== 'undefined') {
        const current = document.documentElement.getAttribute('data-theme') || 'light';
        setActiveTheme(current);
      }
    };
    updateThemeFromDom();
    if (typeof document !== 'undefined' && typeof MutationObserver !== 'undefined') {
      const observer = new MutationObserver(updateThemeFromDom);
      observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
      return () => observer.disconnect();
    }
  }, [theme]);

  const isDark = activeTheme === 'dark';
  const [fallbackProject, setFallbackProject] = useState(null);
  const effectiveProject = useMemo(() => {
    return projectName || fallbackProject || (typeof window !== 'undefined' ? (localStorage.getItem('smart_tracking_active_project') || localStorage.getItem('smartspooling_active_project') || localStorage.getItem('diatrack_active_project')) : null);
  }, [projectName, fallbackProject]);

  // Activity State: 'rel' | 'fmr' | 'spoolgen' | 'checking' | 'ealps' | 'issued'
  const [activity, setActivity] = useState(
    savedFilters?.activity && savedFilters.activity !== 'all' ? savedFilters.activity : 'rel'
  );
  const [dateType, setDateType] = useState(
    savedFilters?.date_type || savedFilters?.period || 'monthly'
  );
  const [fromDate, setFromDate] = useState(() => {
    if (savedFilters?.date_from) return formatDateDDMMMYYYY(savedFilters.date_from);
    return '';
  });
  const [toDate, setToDate] = useState(() => {
    if (savedFilters?.date_to) return formatDateDDMMMYYYY(savedFilters.date_to);
    return '';
  });
  const [dateRangeError, setDateRangeError] = useState(null);

  const [selectedWeek, setSelectedWeek] = useState(
    savedFilters?.selected_week || 'ALL'
  );
  const [selectedUser, setSelectedUser] = useState(
    savedFilters?.selected_user || savedFilters?.user || 'ALL'
  );
  const [searchTerm, setSearchTerm] = useState(
    savedFilters?.analytics_settings?.search_term || ''
  );
  // View mode for Productivity Trend Chart: 'period_wise' (Month Wise) or 'user_wise' (User Wise)
  const [chartViewMode, setChartViewMode] = useState(() => {
    if (savedFilters?.chartView === 'user_wise' || savedFilters?.chart_view === 'user_wise') return 'user_wise';
    return 'period_wise';
  });
  // View mode for Productivity Summary Chart: 'month_wise' (Month Wise) or 'user_wise' (User Wise)
  const [summaryViewMode, setSummaryViewMode] = useState(() => {
    if (savedFilters?.summaryView === 'user_wise' || savedFilters?.summary_view === 'user_wise') return 'user_wise';
    return 'month_wise';
  });
  const summaryViewModeRef = useRef(summaryViewMode);
  useEffect(() => {
    summaryViewModeRef.current = summaryViewMode;
  }, [summaryViewMode]);

  // Chart selection mode: 'productivity' (3D Stacked Tower Chart) or 'fmr_vs_spoolgen' (Field Markup vs Spoolgen)
  const [chartView, setChartView] = useState('productivity');
  const chartViewRef = useRef(chartView);
  useEffect(() => {
    chartViewRef.current = chartView;
  }, [chartView]);

  // Dedicated Field Markup Received and Spoolgen Completed Comparison Data
  const [fmrRawData, setFmrRawData] = useState(null);
  const [spoolgenRawData, setSpoolgenRawData] = useState(null);
  const [isFmrVsSpoolgenLoading, setIsFmrVsSpoolgenLoading] = useState(false);
  // Interactive selection from chart or summary panel (clicked month, date, or user)

  // LEVEL 2: CHART-LOCAL FILTER STATES
  // Chart 1: Monthly Productivity Local Filters
  const [monthlyLocalActivity, setMonthlyLocalActivity] = useState(
    savedFilters?.monthly_activity && savedFilters.monthly_activity !== 'all'
      ? savedFilters.monthly_activity
      : (savedFilters?.activity && savedFilters.activity !== 'all' ? savedFilters.activity : 'rel')
  );
  const [monthlyLocalCategory, setMonthlyLocalCategory] = useState(
    savedFilters?.monthly_category || 'all'
  );
  const [monthlyLocalMetric, setMonthlyLocalMetric] = useState(
    savedFilters?.monthly_metric || 'all'
  );

  // Independent Data Overrides for local monthly filters
  const [monthlyDataOverride, setMonthlyDataOverride] = useState(null);
  const [isMonthlyLoading, setIsMonthlyLoading] = useState(false);

  // Fast In-Memory Data Cache for instant (0ms) activity/category switching
  const activityDataCacheRef = useRef({});
  const requestIdRef = useRef(0);

  // Metric Options for Chart 1
  const METRIC_OPTIONS = useMemo(() => [
    { value: 'all', label: 'All Metrics' },
    { value: 'pcfs', label: 'PCF Files', color: '#9333EA' },
    { value: 'sheets', label: 'ISO Sheets', color: '#3B82F6' },
    { value: 'inch_dia', label: 'InchDia', color: '#EF5350' },
    { value: 'users', label: 'Users', color: '#57B76A' }
  ], []);

  // Category Options for Consolidated Monthly Productivity Chart
  const CATEGORY_OPTIONS = useMemo(() => [
    { value: 'all', label: 'All Categories' },
    { value: 'fresh', label: 'Fresh', color: '#8E44AD' },
    { value: 'revision', label: 'Revision', color: '#F39C12' },
    { value: 'deleted', label: 'Deleted', color: '#E74C3C' },
    { value: 'void', label: 'Void', color: '#1F3A93' }
  ], []);

  // Data & loading states
  const [data, setData] = useState(null);
  const dataRef = useRef(data);
  useEffect(() => {
    dataRef.current = data;
  }, [data]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [localToast, setLocalToast] = useState(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const summaryChartContainerRef = useRef(null);
  const productivityCardRef = useRef(null);

  const triggerToast = (msg, type = 'info') => {
    if (typeof showToast === 'function') {
      showToast(msg, type);
    } else {
      setLocalToast({ id: Date.now(), message: msg, type });
    }
  };

  // Persistent meta lists (retained so dropdowns never flicker or get wiped out)
  const [knownUsers, setKnownUsers] = useState([]);
  const [knownWeeks, setKnownWeeks] = useState([]);

  const abortControllerRef = useRef(null);
  const lastFetchedQueryRef = useRef('');
  const lastSavedFiltersRef = useRef(null);
  const activityChangedRef = useRef(false);

  // Sync state when savedFilters prop updates (on reopening a saved dashboard or resetting)
  useEffect(() => {
    if (!savedFilters) return;
    if (lastSavedFiltersRef.current === savedFilters) return;
    lastSavedFiltersRef.current = savedFilters;

    setActivity(savedFilters.activity && savedFilters.activity !== 'all' ? savedFilters.activity : 'rel');
    setMonthlyLocalActivity(
      savedFilters.monthly_activity && savedFilters.monthly_activity !== 'all'
        ? savedFilters.monthly_activity
        : (savedFilters.activity && savedFilters.activity !== 'all' ? savedFilters.activity : 'rel')
    );
    setMonthlyLocalCategory(savedFilters.monthly_category || 'all');
    setMonthlyLocalMetric(savedFilters.monthly_metric || 'all');
    setDateType(savedFilters.date_type || savedFilters.period || 'monthly');
    if (savedFilters.date_from) {
      setFromDate(formatDateDDMMMYYYY(savedFilters.date_from));
    }
    if (savedFilters.date_to) {
      setToDate(formatDateDDMMMYYYY(savedFilters.date_to));
    }
    setSelectedWeek(savedFilters.selected_week || 'ALL');
    setSelectedUser(savedFilters.selected_user || savedFilters.user || 'ALL');
    if (savedFilters.analytics_settings?.search_term !== undefined) {
      setSearchTerm(savedFilters.analytics_settings.search_term);
    }
    if (savedFilters.summaryView !== undefined || savedFilters.summary_view !== undefined) {
      const mode = (savedFilters.summaryView === 'user_wise' || savedFilters.summary_view === 'user_wise') ? 'user_wise' : 'month_wise';
      setSummaryViewMode(mode);
      summaryViewModeRef.current = mode;
    }
    setDateRangeError(null);
    setMonthlyDataOverride(null);
  }, [savedFilters]);
  // Persist current settings up to App state for Save Dashboard
  const notifySettingsChange = useCallback((overrides = {}) => {
    if (!onSaveFilters) return;
    const nextActivity = overrides.activity !== undefined ? overrides.activity : activity;
    const nextDateType = overrides.date_type !== undefined ? overrides.date_type : dateType;
    const nextFromDate = overrides.date_from !== undefined ? overrides.date_from : fromDate;
    const nextToDate = overrides.date_to !== undefined ? overrides.date_to : toDate;
    const nextWeek = overrides.selected_week !== undefined ? overrides.selected_week : selectedWeek;
    const nextUser = overrides.selected_user !== undefined ? overrides.selected_user : selectedUser;
    const nextSearch = overrides.search_term !== undefined ? overrides.search_term : searchTerm;
    const nextSummaryView = overrides.summaryView !== undefined 
      ? overrides.summaryView 
      : (overrides.summary_view !== undefined ? overrides.summary_view : summaryViewModeRef.current);

    const savedObj = {
      dashboard_id: dashboardId,
      project_name: projectName,
      chart_type: 'stacked_column',
      activity: nextActivity,
      date_type: nextDateType,
      date_from: nextFromDate,
      date_to: nextToDate,
      selected_week: nextWeek,
      selected_user: nextUser,
      summaryView: nextSummaryView,
      summary_view: nextSummaryView,
      chart_settings: {
        chart_type: 'stacked_column',
        metric: 'inch_dia_sum',
        x_axis: nextSummaryView === 'user_wise' ? 'User' : 'Month',
        y_axis: 'InchDia',
        view_mode: nextDateType,
        all_users_selected: nextUser === 'ALL',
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
        grouping: nextSummaryView === 'user_wise' ? 'User Wise' : 'Month Wise',
        activity: nextActivity,
        date_source: data?.date_col || 'Spoolgen Date',
        user_source: data?.user_source_label || 'Allocated',
        iso_source: 'SheetNo',
        inchdia_source: 'InchDia',
        project_source: 'Unit-1',
        search_term: nextSearch
      }
    };
    lastSavedFiltersRef.current = savedObj;
    onSaveFilters(savedObj);
  }, [onSaveFilters, dashboardId, projectName, activity, dateType, fromDate, toDate, selectedWeek, selectedUser, searchTerm, data]);

  useEffect(() => {
    if (data?.available_users?.length) setKnownUsers(data.available_users);
    if (data?.available_weeks?.length) setKnownWeeks(data.available_weeks);
  }, [data]);

  const activeUsers = useMemo(() => {
    return (data?.available_users?.length ? data.available_users : knownUsers);
  }, [data?.available_users, knownUsers]);

  const activeWeeks = useMemo(() => {
    return (data?.available_weeks?.length ? data.available_weeks : knownWeeks);
  }, [data?.available_weeks, knownWeeks]);

  const availableActivities = useMemo(() => {
    if (data?.available_activities && Array.isArray(data.available_activities) && data.available_activities.length > 0) {
      return data.available_activities.filter(a => a.id !== 'all');
    }
    return USER_PRODUCTIVITY_ACTIVITIES;
  }, [data?.available_activities]);

  const userFilterLabel = useMemo(() => {
    if (data?.user_source_label) return data.user_source_label;
    if (activity === 'checking') return 'User (Checked By)';
    if (activity === 'ealps') return 'User (eALPS Done By)';
    if (activity === 'issued') return 'User (Not Available)';
    return 'User (Allocated)';
  }, [data?.user_source_label, activity]);

  const allUserOptionLabel = useMemo(() => {
    if (activity === 'spoolgen') return 'All Spoolgen Users';
    if (activity === 'checking') return 'All Checkers';
    if (activity === 'ealps') return 'All eALPS Users';
    if (activity === 'issued') return 'Not Available';
    return 'All Users';
  }, [activity]);

  const isUserDisabled = useMemo(() => {
    return activity === 'issued' || (!activeUsers || activeUsers.length === 0);
  }, [activity, activeUsers]);

  const tableUserHeader = useMemo(() => {
    if (data?.table_user_label) {
      return data.table_user_label === '-' ? 'User' : data.table_user_label;
    }
    if (activity === 'checking') return 'Checked By';
    if (activity === 'ealps') return 'eALPS Done By';
    if (activity === 'issued') return 'User';
    return 'Allocated';
  }, [data?.table_user_label, activity]);

  const isSingleDate = useMemo(() => {
    if (data?.is_single_date !== undefined) return Boolean(data.is_single_date);
    if (!fromDate || !toDate) return false;
    return formatDateISO(fromDate) === formatDateISO(toDate);
  }, [data?.is_single_date, fromDate, toDate]);

  const singleDateDisplay = useMemo(() => {
    if (data?.single_date) return data.single_date;
    if (fromDate) return fromDate;
    return '';
  }, [data?.single_date, fromDate]);

  // Prefetch other activities in background during idle time for 0ms future switching
  const prefetchRemainingActivities = useCallback((proj, currentAct, cat, dt, dFrom, dTo, week, user, dId, token) => {
    if (!proj) return;
    const allActs = ['rel', 'fmr', 'spoolgen', 'checking', 'ealps', 'issued'];
    const targets = allActs.filter(id => id !== currentAct);

    targets.forEach((actId, index) => {
      const qKey = `${proj}_${actId}_${cat || 'all'}_${dt || 'monthly'}_${dFrom || ''}_${dTo || ''}_${week || 'ALL'}_${user || 'ALL'}`;
      if (globalProductivityCache.has(qKey)) return;

      setTimeout(async () => {
        try {
          if (globalProductivityCache.has(qKey)) return;
          const res = await apiFetch('/project/user-productivity', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...(token ? { 'Authorization': `Bearer ${token}` } : {})
            },
            body: JSON.stringify({
              dashboard_id: dId,
              project_name: proj,
              activity: actId,
              category: cat !== 'all' ? cat : null,
              date_type: dt || 'monthly',
              date_from: dFrom ? formatDateISO(dFrom) : null,
              date_to: dTo ? formatDateISO(dTo) : null,
              selected_week: week !== 'ALL' ? week : null,
              selected_user: user === 'ALL' ? null : user
            })
          });
          if (res.ok) {
            const json = await res.json();
            if (json.status === 'success' && json.data) {
              setGlobalCache(globalProductivityCache, qKey, json.data);
              if (json.data.field_markup_vs_spoolgen) {
                const fmrKey = `${proj}_${actId}_${cat || 'all'}_${dFrom || ''}_${dTo || ''}`;
                setGlobalCache(globalFmrVsSpoolgenCache, fmrKey, json.data.field_markup_vs_spoolgen);
              }
            }
          }
        } catch (_) {}
      }, (index + 1) * 200);
    });
  }, []);

  // Fetch productivity analytics & stacked trend chart from backend
  const fetchProductivityData = useCallback(async () => {
    const proj = effectiveProject || '';

    // Validation Guard: If From Date > To Date, do NOT execute query!
    if (fromDate && toDate) {
      const dFrom = parseDateString(fromDate);
      const dTo = parseDateString(toDate);
      if (dFrom && dTo && dFrom > dTo) {
        setDateRangeError('From Date cannot be later than To Date.');
        setIsLoading(false);
        setIsMonthlyLoading(false);
        return;
      }
    }

    const currentQueryKey = `${proj}_${activity}_${monthlyLocalCategory || 'all'}_${dateType || 'monthly'}_${fromDate || ''}_${toDate || ''}_${selectedWeek || 'ALL'}_${selectedUser || 'ALL'}`;

    // If already in memory cache, restore instantly (0ms) without triggering full loading spinner
    if (globalProductivityCache.has(currentQueryKey)) {
      const cached = globalProductivityCache.get(currentQueryKey);
      setData(cached);
      lastFetchedQueryRef.current = currentQueryKey;
      setIsLoading(false);
      setIsMonthlyLoading(false);
      setError(null);

      if (activity === 'fmr') {
        setFmrRawData(cached);
      } else if (activity === 'spoolgen') {
        setSpoolgenRawData(cached);
      }
      return;
    }

    // If this exact query was just fetched and data is already set, skip
    if (lastFetchedQueryRef.current === currentQueryKey && dataRef.current) {
      setIsLoading(false);
      setIsMonthlyLoading(false);
      return;
    }

    // Cancel any previous in-flight request to avoid race conditions or queue congestion
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const abortController = new AbortController();
    abortControllerRef.current = abortController;

    const thisRequestId = ++requestIdRef.current;
    if (!dataRef.current) {
      setIsLoading(true);
    }
    setIsMonthlyLoading(true);
    setError(null);

    try {
      const payload = {
        dashboard_id: dashboardId,
        project_name: proj || null,
        activity: activity,
        category: monthlyLocalCategory !== 'all' ? monthlyLocalCategory : null,
        date_type: dateType || 'monthly',
        date_from: fromDate ? formatDateISO(fromDate) : null,
        date_to: toDate ? formatDateISO(toDate) : null,
        selected_week: selectedWeek !== 'ALL' ? selectedWeek : null,
        selected_user: selectedUser === 'ALL' ? null : selectedUser
      };

      const token = authToken || (typeof window !== 'undefined' ? (localStorage.getItem('smart_tracking_token') || localStorage.getItem('smartspooling_token') || localStorage.getItem('diatrack_token')) : null);
      const res = await apiFetch('/project/user-productivity', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify(payload),
        signal: abortController.signal
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.detail || `Server returned ${res.status}`);
      }

      const json = await res.json();
      if (abortController.signal.aborted || thisRequestId !== requestIdRef.current) return;

      if (json.status === 'success' && json.data) {
        if (json.data.project && !effectiveProject) {
          setFallbackProject(json.data.project);
          if (typeof window !== 'undefined') {
            localStorage.setItem('smart_tracking_active_project', json.data.project);
          }
        }
        setGlobalCache(globalProductivityCache, currentQueryKey, json.data);
        setData(json.data);
        dataRef.current = json.data;
        setError(null);

        const syncedKey = `${proj || json.data.project || ''}_${activity}_${monthlyLocalCategory || 'all'}_${dateType || 'monthly'}_${fromDate || ''}_${toDate || ''}_${selectedWeek || 'ALL'}_${selectedUser || 'ALL'}`;
        lastFetchedQueryRef.current = syncedKey;
        setGlobalCache(globalProductivityCache, syncedKey, json.data);

        if (activity === 'fmr') {
          setFmrRawData(json.data);
        } else if (activity === 'spoolgen') {
          setSpoolgenRawData(json.data);
        }

        // Prefetch other activities in background during idle time
        prefetchRemainingActivities(proj || json.data.project || '', activity, monthlyLocalCategory, dateType, fromDate, toDate, selectedWeek, selectedUser, dashboardId, token);
      } else {
        throw new Error(json.message || 'Failed to load user productivity data');
      }
    } catch (err) {
      if (err.name === 'AbortError' || err.name === 'CanceledError' || err.message?.toLowerCase().includes('aborted') || thisRequestId !== requestIdRef.current) return;
      console.error('Error fetching user productivity:', err);
      setError(err.message || 'Failed to load data');
      if (typeof showToast === 'function') {
        showToast(err.message || 'Failed to load data', 'error');
      }
    } finally {
      if (thisRequestId === requestIdRef.current && !abortController.signal.aborted) {
        setIsLoading(false);
        setIsMonthlyLoading(false);
      }
    }
  }, [authToken, effectiveProject, activity, monthlyLocalCategory, dateType, fromDate, toDate, selectedWeek, selectedUser, dashboardId, showToast, prefetchRemainingActivities]);

  // Live Filtering & Initial Auto-Load: Trigger only when actual filter params change or refreshTrigger fires
  useEffect(() => {
    if (isVisible) {
      fetchProductivityData();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveProject, activity, monthlyLocalCategory, dateType, fromDate, toDate, selectedWeek, selectedUser, refreshTrigger, isVisible]);

  // Effective dataset for Monthly Productivity
  const effectiveMonthlyData = data;

  // Dedicated fetch effect for Field Markup vs Spoolgen comparison
  useEffect(() => {
    const proj = effectiveProject;
    if (!proj || !isVisible) return;

    const isComparisonView = chartView === 'fmr_vs_spoolgen' || chartView === 'plan_vs_actual';
    if (!isComparisonView) return;

    let isMounted = true;
    const fmrCacheKey = `${proj}_fmr_${monthlyLocalCategory || 'all'}_${dateType || 'monthly'}_${fromDate || ''}_${toDate || ''}_${selectedWeek || 'ALL'}_${selectedUser || 'ALL'}`;
    const spoolCacheKey = `${proj}_spoolgen_${monthlyLocalCategory || 'all'}_${dateType || 'monthly'}_${fromDate || ''}_${toDate || ''}_${selectedWeek || 'ALL'}_${selectedUser || 'ALL'}`;

    const cachedFmr = globalProductivityCache.get(fmrCacheKey);
    const cachedSpool = globalProductivityCache.get(spoolCacheKey);

    if (cachedFmr) setFmrRawData(cachedFmr);
    if (cachedSpool) setSpoolgenRawData(cachedSpool);

    if (cachedFmr && cachedSpool) {
      setIsFmrVsSpoolgenLoading(false);
      return;
    }

    if (!fmrRawData || !spoolgenRawData) {
      setIsFmrVsSpoolgenLoading(true);
    }

    const fetchBoth = async () => {
      try {
        const token = authToken || (typeof window !== 'undefined' ? (localStorage.getItem('smart_tracking_token') || localStorage.getItem('smartspooling_token') || localStorage.getItem('diatrack_token')) : null);
        const headers = {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        };

        const basePayload = {
          dashboard_id: dashboardId,
          project_name: proj,
          category: monthlyLocalCategory !== 'all' ? monthlyLocalCategory : null,
          date_type: dateType || 'monthly',
          date_from: fromDate ? formatDateISO(fromDate) : null,
          date_to: toDate ? formatDateISO(toDate) : null,
          selected_week: selectedWeek !== 'ALL' ? selectedWeek : null,
          selected_user: selectedUser === 'ALL' ? null : selectedUser
        };

        const fetchFmrPromise = cachedFmr
          ? Promise.resolve({ ok: true, json: () => Promise.resolve({ status: 'success', data: cachedFmr }) })
          : apiFetch('/project/user-productivity', {
              method: 'POST',
              headers,
              body: JSON.stringify({ ...basePayload, activity: 'fmr' })
            });

        const fetchSpoolPromise = cachedSpool
          ? Promise.resolve({ ok: true, json: () => Promise.resolve({ status: 'success', data: cachedSpool }) })
          : apiFetch('/project/user-productivity', {
              method: 'POST',
              headers,
              body: JSON.stringify({ ...basePayload, activity: 'spoolgen' })
            });

        const [resFmr, resSpool] = await Promise.all([fetchFmrPromise, fetchSpoolPromise]);

        if (!isMounted) return;

        let dataFmr = cachedFmr;
        let dataSpool = cachedSpool;

        if (!dataFmr && resFmr?.ok) {
          const jsonFmr = await resFmr.json();
          if (jsonFmr.status === 'success' && jsonFmr.data) {
            dataFmr = jsonFmr.data;
            setGlobalCache(globalProductivityCache, fmrCacheKey, dataFmr);
          }
        }

        if (!dataSpool && resSpool?.ok) {
          const jsonSpool = await resSpool.json();
          if (jsonSpool.status === 'success' && jsonSpool.data) {
            dataSpool = jsonSpool.data;
            setGlobalCache(globalProductivityCache, spoolCacheKey, dataSpool);
          }
        }

        if (isMounted) {
          if (dataFmr) setFmrRawData(dataFmr);
          if (dataSpool) setSpoolgenRawData(dataSpool);
        }
      } catch (err) {
        console.error('[FMR vs Spoolgen] Error loading comparison data:', err);
      } finally {
        if (isMounted) {
          setIsFmrVsSpoolgenLoading(false);
        }
      }
    };

    fetchBoth();

    return () => {
      isMounted = false;
    };
  }, [chartView, effectiveProject, monthlyLocalCategory, dateType, fromDate, toDate, selectedWeek, selectedUser, dashboardId, authToken, isVisible]);

  // Processed Field Markup vs Spoolgen comparison data (Month Wise & User Wise)
  const fmrVsSpoolgenProcessedData = useMemo(() => {
    const isUserWise = summaryViewMode === 'user_wise';

    if (isUserWise) {
      // USER WISE COMPARISON
      const fmrUsers = (fmrRawData?.user_productivity_summary || []).reduce((acc, u) => {
        if (u.user) acc[u.user] = u;
        return acc;
      }, {});

      const spoolUsers = (spoolgenRawData?.user_productivity_summary || []).reduce((acc, u) => {
        if (u.user) acc[u.user] = u;
        return acc;
      }, {});

      const allUserKeys = Array.from(new Set([...Object.keys(fmrUsers), ...Object.keys(spoolUsers)])).sort((a, b) => a.localeCompare(b));

      let cumFmr = 0;
      let cumSpool = 0;

      const dataList = allUserKeys.map((userName) => {
        const fmrItem = fmrUsers[userName];
        const spoolItem = spoolUsers[userName];

        const fmrVal = Number(fmrItem?.inch_dia ?? 0);
        const spoolVal = Number(spoolItem?.inch_dia ?? 0);

        cumFmr = Math.round((cumFmr + fmrVal) * 100) / 100;
        cumSpool = Math.round((cumSpool + spoolVal) * 100) / 100;

        return {
          user: userName,
          label: userName,
          field_markup: fmrVal,
          spoolgen: spoolVal,
          field_markup_cumulative: cumFmr,
          spoolgen_cumulative: cumSpool
        };
      });

      const totalFmr = Math.round(dataList.reduce((acc, d) => acc + d.field_markup, 0) * 100) / 100;
      const totalSpool = Math.round(dataList.reduce((acc, d) => acc + d.spoolgen, 0) * 100) / 100;

      return {
        data: dataList,
        totalFieldMarkup: totalFmr,
        totalSpoolgen: totalSpool,
        totalInchdia: Math.max(totalFmr, totalSpool),
        activityName: 'Field Markup vs Spoolgen',
        isUserWise: true,
        hasData: dataList.length > 0
      };
    } else {
      // MONTH WISE COMPARISON
      const fmrMonths = (fmrRawData?.monthly_productivity_summary || fmrRawData?.monthly_summary || []).reduce((acc, m) => {
        const k = m.month_key || m.ym_sort || m.month;
        if (k) acc[k] = m;
        return acc;
      }, {});

      const spoolMonths = (spoolgenRawData?.monthly_productivity_summary || spoolgenRawData?.monthly_summary || []).reduce((acc, m) => {
        const k = m.month_key || m.ym_sort || m.month;
        if (k) acc[k] = m;
        return acc;
      }, {});

      const allMonthKeys = Array.from(new Set([...Object.keys(fmrMonths), ...Object.keys(spoolMonths)])).sort((a, b) => a.localeCompare(b));

      let cumFmr = 0;
      let cumSpool = 0;

      const dataList = allMonthKeys.map((mk) => {
        const fmrItem = fmrMonths[mk];
        const spoolItem = spoolMonths[mk];

        const monthLabel = fmrItem?.month || fmrItem?.label || spoolItem?.month || spoolItem?.label || mk;
        const fmrVal = Number(fmrItem?.inch_dia ?? 0);
        const spoolVal = Number(spoolItem?.inch_dia ?? 0);

        cumFmr = Math.round((cumFmr + fmrVal) * 100) / 100;
        cumSpool = Math.round((cumSpool + spoolVal) * 100) / 100;

        return {
          monthKey: mk,
          month: monthLabel,
          label: monthLabel,
          field_markup: fmrVal,
          spoolgen: spoolVal,
          field_markup_cumulative: cumFmr,
          spoolgen_cumulative: cumSpool
        };
      });

      const totalFmr = Math.round(dataList.reduce((acc, d) => acc + d.field_markup, 0) * 100) / 100;
      const totalSpool = Math.round(dataList.reduce((acc, d) => acc + d.spoolgen, 0) * 100) / 100;

      return {
        data: dataList,
        totalFieldMarkup: totalFmr,
        totalSpoolgen: totalSpool,
        totalInchdia: Math.max(totalFmr, totalSpool),
        activityName: 'Field Markup vs Spoolgen',
        isUserWise: false,
        hasData: dataList.length > 0
      };
    }
  }, [fmrRawData, spoolgenRawData, summaryViewMode]);

  // Compatibility alias
  const planVsActualProcessedData = fmrVsSpoolgenProcessedData;

  const activityOptions = useMemo(() => {
    return availableActivities.map(a => ({ value: a.id, label: a.label }));
  }, [availableActivities]);

  const monthlyActivityLabel = useMemo(() => {
    const actObj = availableActivities.find(a => a.id === monthlyLocalActivity);
    return actObj ? actObj.label : (monthlyLocalActivity ? monthlyLocalActivity.charAt(0).toUpperCase() + monthlyLocalActivity.slice(1) : 'Engg Released ISO');
  }, [availableActivities, monthlyLocalActivity]);

  // Ensure monthlyLocalActivity is always valid among availableActivities (e.g. if issued is missing)
  useEffect(() => {
    if (availableActivities.length > 0 && !availableActivities.some(a => a.id === monthlyLocalActivity)) {
      setMonthlyLocalActivity(availableActivities[0].id);
    }
  }, [availableActivities, monthlyLocalActivity]);

  const handleGroupingModeChange = (mode) => {
    if (mode === summaryViewMode) return;
    setSummaryViewMode(mode);
    summaryViewModeRef.current = mode;
    notifySettingsChange({
      summaryView: mode,
      summary_view: mode
    });
  };

  const handleChartViewSelect = useCallback((view) => {
    if (view === chartView) return;
    setChartView(view);
    chartViewRef.current = view;

    if (view === 'fmr_vs_spoolgen') {
      const proj = effectiveProject;
      const fmrCacheKey = `${proj}_fmr_${monthlyLocalCategory || 'all'}_${dateType || 'monthly'}_${fromDate || ''}_${toDate || ''}_${selectedWeek || 'ALL'}_${selectedUser || 'ALL'}`;
      const spoolCacheKey = `${proj}_spoolgen_${monthlyLocalCategory || 'all'}_${dateType || 'monthly'}_${fromDate || ''}_${toDate || ''}_${selectedWeek || 'ALL'}_${selectedUser || 'ALL'}`;

      const cachedFmr = globalProductivityCache.get(fmrCacheKey);
      const cachedSpool = globalProductivityCache.get(spoolCacheKey);

      if (cachedFmr) setFmrRawData(cachedFmr);
      if (cachedSpool) setSpoolgenRawData(cachedSpool);

      if (cachedFmr && cachedSpool) {
        setIsFmrVsSpoolgenLoading(false);
      }
    }
  }, [chartView, effectiveProject, monthlyLocalCategory, dateType, fromDate, toDate, selectedWeek, selectedUser]);

  const handleResetMonthlyFilters = () => {
    const defaultAct = (availableActivities && availableActivities.length > 0) ? availableActivities[0].id : 'rel';
    setActivity(defaultAct);
    setMonthlyLocalActivity(defaultAct);
    setMonthlyLocalCategory('all');
    setMonthlyLocalMetric('all');
    setSelectedUser('ALL');
    setSummaryViewMode('month_wise');
    summaryViewModeRef.current = 'month_wise';
    setChartView('productivity');
    setDateRangeError(null);
    setFromDate('');
    setToDate('');
    setData(null);
    setIsLoading(true);
    setIsMonthlyLoading(true);
    notifySettingsChange({
      activity: defaultAct,
      monthly_activity: defaultAct,
      date_from: '',
      date_to: '',
      selected_user: 'ALL',
      summaryView: 'month_wise',
      summary_view: 'month_wise'
    });
  };

  // Handlers for Instant Live Filtering
  const handleActivitySelect = (actId) => {
    if (actId === activity) return;
    setActivity(actId);
    setMonthlyLocalActivity(actId);
    setSelectedUser('ALL');
    setDateRangeError(null);
    setFromDate('');
    setToDate('');

    const proj = effectiveProject;
    const currentQueryKey = `${proj}_${actId}_${monthlyLocalCategory || 'all'}_${dateType || 'monthly'}____ALL_ALL`;

    // 1. Instant cache check for productivity data
    if (globalProductivityCache.has(currentQueryKey)) {
      const cached = globalProductivityCache.get(currentQueryKey);
      setData(cached);
      if (actId === 'fmr') setFmrRawData(cached);
      if (actId === 'spoolgen') setSpoolgenRawData(cached);
      lastFetchedQueryRef.current = currentQueryKey;
      setIsLoading(false);
      setIsMonthlyLoading(false);
      setError(null);
    } else {
      setIsMonthlyLoading(true);
    }

    notifySettingsChange({
      activity: actId,
      monthly_activity: actId,
      date_from: '',
      date_to: '',
      selected_user: 'ALL',
      summaryView: summaryViewModeRef.current,
      summary_view: summaryViewModeRef.current
    });
  };

  const handleFromDateChange = (val) => {
    setFromDate(val);
    if (val && toDate) {
      const dFrom = parseDateString(val);
      const dTo = parseDateString(toDate);
      if (dFrom && dTo && dFrom > dTo) {
        setDateRangeError('From Date cannot be later than To Date.');
        return;
      }
    }
    setDateRangeError(null);
    notifySettingsChange({ date_from: val, date_to: toDate });
  };

  const handleToDateChange = (val) => {
    setToDate(val);
    if (fromDate && val) {
      const dFrom = parseDateString(fromDate);
      const dTo = parseDateString(val);
      if (dFrom && dTo && dFrom > dTo) {
        setDateRangeError('From Date cannot be later than To Date.');
        return;
      }
    }
    setDateRangeError(null);
    notifySettingsChange({ date_from: fromDate, date_to: val });
  };

  const handleWeekChange = (e) => {
    const val = e.target.value;
    setSelectedWeek(val);
    notifySettingsChange({ selected_week: val });
  };

  const handleUserChange = (e) => {
    const val = e.target.value;
    setSelectedUser(val);
    notifySettingsChange({ selected_user: val });
  };

  const handleResetFilters = () => {
    const defaultAct = (availableActivities && availableActivities.length > 0)
      ? availableActivities[0].id
      : 'rel';
    activityChangedRef.current = true;
    setActivity(defaultAct);
    setMonthlyLocalActivity(defaultAct);
    setMonthlyLocalCategory('all');
    setMonthlyLocalMetric('all');
    setMonthlyDataOverride(null);
    setDateType('monthly');
    setSelectedWeek('ALL');
    setSelectedUser('ALL');
    setSearchTerm('');
    setSummaryViewMode('month_wise');
    setChartView('productivity');
    summaryViewModeRef.current = 'month_wise';
    setDateRangeError(null);
    setFromDate(data?.min_date || '');
    setToDate(data?.max_date || '');
    notifySettingsChange({
      activity: defaultAct,
      date_type: 'monthly',
      selected_week: 'ALL',
      selected_user: 'ALL',
      search_term: '',
      date_from: data?.min_date || '',
      date_to: data?.max_date || '',
      summaryView: 'month_wise',
      summary_view: 'month_wise'
    });
  };

  // Filtered table rows
  const tableRows = useMemo(() => {
    if (!data?.summary_table) return [];
    if (!searchTerm.trim()) return data.summary_table;
    const term = searchTerm.toLowerCase().trim();
    return data.summary_table.filter(r =>
      ((r.allocated || r.allocated_user || r.user_name) && (r.allocated || r.allocated_user || r.user_name).toLowerCase().includes(term)) ||
      (r.project && r.project.toLowerCase().includes(term))
    );
  }, [data?.summary_table, searchTerm]);

  // Dynamic Totals (recalculated from displayed rows)
  const computedSummary = useMemo(() => {
    const rows = tableRows;
    const userCount = rows.length;
    if (userCount === 0) {
      return {
        userCount: 0,
        totals: { pcfs: null, iso_sheets: null, inch_dia: null }
      };
    }

    const hasPcfs = rows.some(r => r.pcfs !== null && r.pcfs !== undefined && !['none', 'null', 'nan', '-', ''].includes(String(r.pcfs).trim().toLowerCase()));
    const hasIso = rows.some(r => r.iso_sheets !== null && r.iso_sheets !== undefined && !['none', 'null', 'nan', '-', ''].includes(String(r.iso_sheets).trim().toLowerCase()));
    const hasInchDia = rows.some(r => r.inch_dia !== null && r.inch_dia !== undefined && !['none', 'null', 'nan', '-', ''].includes(String(r.inch_dia).trim().toLowerCase()));

    const totalPcfs = hasPcfs ? rows.reduce((acc, r) => acc + (r.pcfs !== null && r.pcfs !== undefined && !isNaN(Number(r.pcfs)) ? Number(r.pcfs) : 0), 0) : null;
    const totalIso = hasIso ? rows.reduce((acc, r) => acc + (r.iso_sheets !== null && r.iso_sheets !== undefined && !isNaN(Number(r.iso_sheets)) ? Number(r.iso_sheets) : 0), 0) : null;
    const totalInchDia = hasInchDia ? Math.round(rows.reduce((acc, r) => acc + (r.inch_dia !== null && r.inch_dia !== undefined && !isNaN(Number(r.inch_dia)) ? Number(r.inch_dia) : 0), 0) * 100) / 100 : null;

    return {
      userCount,
      totals: {
        pcfs: totalPcfs,
        iso_sheets: totalIso,
        inch_dia: totalInchDia
      }
    };
  }, [tableRows]);


  // Productivity Summary Data (Month Wise vs User Wise)
  const activeSummaryData = useMemo(() => {
    if (summaryViewMode === 'user_wise') {
      return effectiveMonthlyData?.user_productivity_summary || [];
    }
    const rawList = effectiveMonthlyData?.monthly_productivity_summary || effectiveMonthlyData?.monthly_summary || [];
    // Ensure chronological sorting by month_key (YYYY-MM)
    return [...rawList].sort((a, b) => {
      const keyA = a.month_key || a.ym_sort || '';
      const keyB = b.month_key || b.ym_sort || '';
      if (keyA && keyB) return keyA.localeCompare(keyB);
      return 0;
    });
  }, [summaryViewMode, effectiveMonthlyData?.user_productivity_summary, effectiveMonthlyData?.monthly_productivity_summary, effectiveMonthlyData?.monthly_summary]);

  // Lower Summary Chart dynamic layout & rotation variables (Diagonal -45deg X-axis labels)
  const summaryChartIsRotated = summaryViewMode !== 'user_wise'
    || activeSummaryData.length > 3
    || activeSummaryData.some(d => (d.label || '').length > 6);
  const summaryChartAngle = summaryChartIsRotated ? -45 : 0;
  const summaryChartAnchor = summaryChartIsRotated ? 'end' : 'middle';
  const summaryChartXAxisHeight = summaryChartIsRotated ? 75 : 40;
  const summaryChartBottomMargin = summaryChartIsRotated ? 45 : 28;
  const summaryChartNeedsScroll = activeSummaryData.length > 8;
  const summaryChartWidth = summaryChartNeedsScroll ? `${140 + 110 + 110 + activeSummaryData.length * 95}px` : '100%';

  // Maximum source metric values across active categories for normalized tier visual heights
  const maxSummaryMetricValues = useMemo(() => {
    if (!activeSummaryData || activeSummaryData.length === 0) {
      return { inch_dia: 1, pcfs: 1, sheets: 1, users: 1 };
    }
    return {
      inch_dia: Math.max(...activeSummaryData.map((d) => Number(d.inch_dia) || 0), 1),
      pcfs: Math.max(...activeSummaryData.map((d) => Number(d.pcfs) || 0), 1),
      sheets: Math.max(...activeSummaryData.map((d) => Number(d.sheets) || 0), 1),
      users: Math.max(...activeSummaryData.map((d) => Number(d.users) || 0), 1)
    };
  }, [activeSummaryData]);

  // Chart data with computed visual stack height for ONE 3D tower per category
  const chartDataWithStack = useMemo(() => {
    if (!activeSummaryData || activeSummaryData.length === 0) return [];
    return activeSummaryData.map((d) => {
      const showInch = monthlyLocalMetric === 'all' || monthlyLocalMetric === 'inch_dia';
      const showPcfs = monthlyLocalMetric === 'all' || monthlyLocalMetric === 'pcfs';
      const showSheets = monthlyLocalMetric === 'all' || monthlyLocalMetric === 'sheets';
      const showUsers = monthlyLocalMetric === 'all' || monthlyLocalMetric === 'users';

      const isSolo = monthlyLocalMetric !== 'all';
      const hInchDia = showInch ? computeSegmentHeight(d.inch_dia, maxSummaryMetricValues.inch_dia, isSolo ? 28 : 20, isSolo ? 95 : 78) : 0;
      const hPcfs = showPcfs ? computeSegmentHeight(d.pcfs, maxSummaryMetricValues.pcfs, isSolo ? 28 : 20, isSolo ? 95 : 70) : 0;
      const hSheets = showSheets ? computeSegmentHeight(d.sheets, maxSummaryMetricValues.sheets, isSolo ? 28 : 20, isSolo ? 95 : 70) : 0;
      const hUsers = showUsers ? computeSegmentHeight(d.users, maxSummaryMetricValues.users, isSolo ? 28 : 18, isSolo ? 95 : 48) : 0;

      const activeCount = [hInchDia, hPcfs, hSheets, hUsers].filter((h) => h > 0).length;
      const gaps = Math.max(0, activeCount - 1) * 3;
      const visualTotal = hInchDia + hPcfs + hSheets + hUsers + gaps;
      return {
        ...d,
        visual_stack_total: Math.max(visualTotal, 1)
      };
    });
  }, [activeSummaryData, maxSummaryMetricValues, monthlyLocalMetric]);

  const isUserColAvailable = useMemo(() => {
    return !(effectiveMonthlyData?.table_user_label === '-' && !effectiveMonthlyData?.available_activities?.find(a => a.id === monthlyLocalActivity)?.user_col);
  }, [effectiveMonthlyData?.table_user_label, effectiveMonthlyData?.available_activities, monthlyLocalActivity]);

  const totalPcfs = useMemo(() => {
    if (!activeSummaryData || activeSummaryData.length === 0) return 0;
    return activeSummaryData.reduce((acc, r) => acc + (Number(r.pcfs) || 0), 0);
  }, [activeSummaryData]);

  const totalSheets = useMemo(() => {
    if (!activeSummaryData || activeSummaryData.length === 0) return 0;
    const sum = activeSummaryData.reduce((acc, r) => acc + (Number(r.sheets) || 0), 0);
    return Math.round(sum * 100) / 100;
  }, [activeSummaryData]);

  const totalInchDia = useMemo(() => {
    if (!activeSummaryData || activeSummaryData.length === 0) return 0;
    const sum = activeSummaryData.reduce((acc, r) => acc + (Number(r.inch_dia) || 0), 0);
    return Math.round(sum * 100) / 100;
  }, [activeSummaryData]);

  const totalUsers = useMemo(() => {
    if (!isUserColAvailable) return '-';
    if (!activeSummaryData || activeSummaryData.length === 0) return 0;
    if (summaryViewMode === 'user_wise') {
      return activeSummaryData.length;
    }
    if (effectiveMonthlyData?.totals?.user_count !== undefined && effectiveMonthlyData?.totals?.user_count !== null) {
      return effectiveMonthlyData.totals.user_count;
    }
    return activeSummaryData.reduce((acc, r) => acc + (Number(r.users) || 0), 0);
  }, [isUserColAvailable, activeSummaryData, summaryViewMode, effectiveMonthlyData?.totals?.user_count]);

  // Average calculations for Month Wise & User Wise (derived from qualifying displayed categories)
  const avgPcfs = useMemo(() => {
    if (!activeSummaryData.length || totalPcfs === null || totalPcfs === undefined) return null;
    return Math.round(Number(totalPcfs) / activeSummaryData.length);
  }, [activeSummaryData.length, totalPcfs]);

  const avgSheets = useMemo(() => {
    if (!activeSummaryData.length || totalSheets === null || totalSheets === undefined) return null;
    return Math.round((Number(totalSheets) / activeSummaryData.length) * 100) / 100;
  }, [activeSummaryData.length, totalSheets]);

  const avgInchDia = useMemo(() => {
    if (!activeSummaryData.length || totalInchDia === null || totalInchDia === undefined) return null;
    return Math.round((Number(totalInchDia) / activeSummaryData.length) * 100) / 100;
  }, [activeSummaryData.length, totalInchDia]);

  const avgUsers = useMemo(() => {
    if (!isUserColAvailable || !activeSummaryData.length) return null;
    if (summaryViewMode === 'user_wise') return 1;
    const validUserSum = activeSummaryData.reduce((acc, d) => acc + (d.users !== null && d.users !== undefined ? Number(d.users) : 0), 0);
    return Math.round((validUserSum / activeSummaryData.length) * 10) / 10;
  }, [isUserColAvailable, activeSummaryData, summaryViewMode]);

  const summaryGroupingHeader = useMemo(() => {
    if (summaryViewMode === 'user_wise') return tableUserHeader || 'User';
    return isSingleDate ? 'Date' : 'Month';
  }, [summaryViewMode, tableUserHeader, isSingleDate]);

  const summarySubtitle = useMemo(() => {
    if (summaryViewMode === 'user_wise') return 'User-wise PCFs • Sheets • InchDia • Users';
    if (isSingleDate) return 'Date-wise PCFs • Sheets • InchDia • Users';
    return 'Month-wise PCFs • Sheets • InchDia • Users';
  }, [summaryViewMode, isSingleDate]);

  const currentActivityLabel = useMemo(() => {
    const actObj = data?.available_activities?.find(a => a.id === activity) || availableActivities.find(a => a.id === activity);
    return actObj ? actObj.label : (activity ? activity.charAt(0).toUpperCase() + activity.slice(1) : 'Engg Released ISO');
  }, [data?.available_activities, availableActivities, activity]);


  // Authoritative label resolution for PDF export
  const activeProjectName = useMemo(() => {
    return (projectName || effectiveProject || data?.project || 'Project').trim();
  }, [projectName, effectiveProject, data]);

  const categoryLabel = useMemo(() => {
    const opt = CATEGORY_OPTIONS.find((o) => o.value === monthlyLocalCategory);
    return opt ? opt.label : (monthlyLocalCategory === 'all' ? 'All Categories' : (monthlyLocalCategory || 'All Categories'));
  }, [CATEGORY_OPTIONS, monthlyLocalCategory]);

  const metricLabel = useMemo(() => {
    const opt = METRIC_OPTIONS.find((o) => o.value === monthlyLocalMetric);
    return opt ? opt.label : (monthlyLocalMetric === 'all' ? 'All Metrics' : (monthlyLocalMetric || 'All Metrics'));
  }, [METRIC_OPTIONS, monthlyLocalMetric]);

  const userLabel = useMemo(() => {
    if (!selectedUser || selectedUser === 'ALL') {
      return allUserOptionLabel || 'All Users';
    }
    return selectedUser;
  }, [selectedUser, allUserOptionLabel]);

  // Helper to generate authoritative, clean export filename
  const getExportFilename = useCallback(() => {
    const cleanProj = (activeProjectName || 'Project')
      .replace(/[/\\?%*:|"<>]/g, '')
      .replace(/\s+/g, '_');
    const ts = formatExportDateTime(new Date());
    return `Monthly_Productivity_${cleanProj}_${ts.fileDate}_${ts.fileTime}.pdf`;
  }, [activeProjectName]);

  // Download PDF: Uses ONE common generator (generateMonthlyProductivityPDF) with identical
  // report content, export-only header, dynamic filters, and filesystem-safe filename.
  const handleDownloadPdf = async () => {
    if (isExportingPdf) return;
    const cardEl = productivityCardRef.current;
    if (!cardEl) {
      triggerToast('No productivity card available to export.', 'warning');
      return;
    }

    if (chartView === 'fmr_vs_spoolgen' || chartView === 'plan_vs_actual') {
      if (!fmrVsSpoolgenProcessedData.data || fmrVsSpoolgenProcessedData.data.length === 0) {
        triggerToast('No Field Markup vs Spoolgen data available to export.', 'warning');
        return;
      }
    } else {
      if (!activeSummaryData || activeSummaryData.length === 0) {
        triggerToast('No productivity data available to export.', 'warning');
        return;
      }
    }

    setIsExportingPdf(true);
    try {
      const result = await generateMonthlyProductivityPDF({
        cardElement: cardEl,
        projectName: activeProjectName,
        fromDate,
        toDate,
        selectedUser,
        userLabel,
        selectedCategory: monthlyLocalCategory,
        categoryLabel,
        selectedMetric: monthlyLocalMetric,
        metricLabel,
        chartView,
        summaryViewMode,
        currentActivityLabel,
        isDark
      });

      // Electron Desktop Environment
      if (typeof window !== 'undefined' && window.electronAPI?.saveExportFile) {
        try {
          const saveRes = await window.electronAPI.saveExportFile({
            defaultName: result.filename,
            extension: 'pdf',
            base64Data: result.pdfBase64
          });
          if (saveRes && !saveRes.canceled) {
            triggerToast('Monthly Productivity PDF downloaded successfully.', 'success');
            return;
          }
          if (saveRes?.canceled) {
            return;
          }
        } catch (e) {
          console.warn('Electron save fallback:', e);
        }
      }

      // Browser Environment
      result.doc.save(result.filename);
      triggerToast('Monthly Productivity PDF downloaded successfully.', 'success');
    } catch (err) {
      console.error('[PDF Export] Error generating Monthly Productivity PDF:', err);
      triggerToast('Unable to generate Monthly Productivity PDF.', 'error');
    } finally {
      setIsExportingPdf(false);
    }
  };

  return (
    <div className="fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '20px', width: '100%' }}>
      <style>{`
        @keyframes chartShimmer {
          0% { transform: translateX(-100%); }
          50% { transform: translateX(150%); }
          100% { transform: translateX(350%); }
        }
      `}</style>
      {/* Optional Top API Error Alert */}
      {error && (
        <div style={{
          background: 'rgba(239, 68, 68, 0.1)',
          border: '1px solid rgba(239, 68, 68, 0.3)',
          color: '#EF4444',
          borderRadius: '12px',
          padding: '12px 18px',
          fontSize: '13px',
          fontWeight: 600,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px'
        }}>
          <span>{error}</span>
          <button
            type="button"
            onClick={fetchProductivityData}
            style={{
              background: '#EF4444',
              color: '#FFFFFF',
              border: 'none',
              borderRadius: '6px',
              padding: '4px 12px',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer'
            }}
          >
            Retry
          </button>
        </div>
      )}

      {/* =========================================================================
          MONTHLY PRODUCTIVITY (PRIMARY ANALYTICS & 2-ROW CONSOLIDATED FILTER TOOLBAR)
          ========================================================================= */}
      <div
        ref={productivityCardRef}
        style={{
        background: isDark ? '#0B2033' : 'var(--bg-card)',
        borderRadius: '16px',
        border: isDark ? '1px solid rgba(56, 189, 248, 0.20)' : '1px solid var(--border-color)',
        padding: '24px',
        boxShadow: isDark ? '0 10px 30px rgba(0, 0, 0, 0.22)' : 'var(--shadow-sm)',
        display: 'flex',
        flexDirection: 'column',
        gap: '20px'
      }}>
        {/* Header & 2-Row Consolidated Filter Toolbar with Toolbar Swap + Switch Chart */}
        <div style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '14px',
          borderBottom: isDark ? '1px solid rgba(56, 189, 248, 0.20)' : '1px solid var(--border-color)',
          paddingBottom: '16px'
        }}>
          {/* TOP ROW: Title on Left, Reset Filters + Download PDF on Right */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '14px'
          }}>
            <div>
              <h3 style={{
                fontSize: '18px',
                fontWeight: 800,
                color: isDark ? '#F1F5F9' : 'var(--text-primary)',
                margin: 0,
                display: 'flex',
                alignItems: 'center',
                gap: '9px',
                letterSpacing: '-0.3px'
              }}>
                <BarChart3 size={20} style={{ color: '#3B82F6' }} />
                {(chartView === 'fmr_vs_spoolgen' || chartView === 'plan_vs_actual')
                  ? `Field Markup vs Spoolgen - ${summaryViewMode === 'user_wise' ? 'User Wise' : 'Month Wise'}`
                  : (summaryViewMode === 'user_wise'
                      ? `${tableUserHeader} Productivity`
                      : (isSingleDate ? 'Daily Productivity Summary' : 'Monthly Productivity'))}
              </h3>
              <p style={{
                fontSize: '12.5px',
                color: isDark ? '#94A3B8' : 'var(--text-secondary)',
                margin: '3px 0 0 0',
                fontWeight: 600,
                letterSpacing: '0.2px'
              }}>
                {(chartView === 'fmr_vs_spoolgen' || chartView === 'plan_vs_actual')
                  ? `${projectName || 'Current Project'} • ${fromDate || 'Start'} → ${toDate || 'End'}`
                  : (summaryViewMode === 'user_wise'
                      ? 'User-wise PCFs • Sheets • InchDia • Users'
                      : (isSingleDate ? 'Date-wise PCFs • Sheets • InchDia • Users' : 'PCFs • Sheets • InchDia • Users'))}
              </p>
            </div>

            {/* TOP RIGHT: [ Reset Filters ] [ Download PDF ] */}
            <div
              className="export-action-buttons"
              data-export-ignore="true"
              style={{ display: 'flex', alignItems: 'center', gap: '8px' }}
            >
              <button
                type="button"
                onClick={handleResetFilters}
                title="Reset all filters to defaults"
                style={{
                  height: '34px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '0 12px',
                  borderRadius: '8px',
                  border: isDark ? '1px solid rgba(239, 68, 68, 0.4)' : '1px solid rgba(239, 68, 68, 0.3)',
                  background: isDark ? 'rgba(239, 68, 68, 0.15)' : 'rgba(239, 68, 68, 0.08)',
                  color: '#EF4444',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                  whiteSpace: 'nowrap',
                  boxSizing: 'border-box'
                }}
              >
                <RotateCcw size={13} />
                <span>Reset Filters</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={isExportingPdf || ((chartView === 'fmr_vs_spoolgen' || chartView === 'plan_vs_actual') ? fmrVsSpoolgenProcessedData.data.length === 0 : activeSummaryData.length === 0)}
                title={((chartView === 'fmr_vs_spoolgen' || chartView === 'plan_vs_actual') ? fmrVsSpoolgenProcessedData.data.length === 0 : activeSummaryData.length === 0) ? 'No data available to export' : ((chartView === 'fmr_vs_spoolgen' || chartView === 'plan_vs_actual') ? 'Download Field Markup vs Spoolgen PDF' : 'Download Monthly Productivity PDF')}
                style={{
                  height: '34px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '0 14px',
                  borderRadius: '8px',
                  border: 'none',
                  background: 'linear-gradient(135deg, #06B6D4 0%, #2563EB 100%)',
                  color: '#FFFFFF',
                  fontWeight: 700,
                  fontSize: '12px',
                  cursor: (isExportingPdf || ((chartView === 'fmr_vs_spoolgen' || chartView === 'plan_vs_actual') ? fmrVsSpoolgenProcessedData.data.length === 0 : activeSummaryData.length === 0)) ? 'not-allowed' : 'pointer',
                  opacity: (isExportingPdf || ((chartView === 'fmr_vs_spoolgen' || chartView === 'plan_vs_actual') ? fmrVsSpoolgenProcessedData.data.length === 0 : activeSummaryData.length === 0)) ? 0.65 : 1,
                  boxShadow: '0 2px 8px rgba(37, 99, 235, 0.28)',
                  transition: 'all 0.15s ease',
                  whiteSpace: 'nowrap',
                  boxSizing: 'border-box'
                }}
              >
                {isExportingPdf ? (
                  <Loader2 size={13} className="spin" />
                ) : (
                  <Download size={13} />
                )}
                <span>{isExportingPdf ? 'Generating PDF...' : 'Download PDF'}</span>
              </button>
            </div>
          </div>

          {/* ROW 1: Filter Controls (From Date, To Date, User, Category, Metric, Month Wise / User Wise Toggle) */}
          <div style={{
            display: 'flex',
            alignItems: 'flex-end',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px'
          }}>
            {/* Filter Controls Left */}
            <div style={{
              display: 'flex',
              alignItems: 'flex-end',
              flexWrap: 'wrap',
              gap: '10px'
            }}>
              {/* From Date */}
              <div data-export-filter="from-date" style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                <span style={{ fontSize: '11px', fontWeight: 700, color: isDark ? '#94A3B8' : '#64748B', letterSpacing: '0.2px' }}>
                  From Date
                </span>
                <div style={{ width: '145px' }}>
                  <DatePickerField
                    value={fromDate}
                    onChange={handleFromDateChange}
                    placeholder={data?.min_date ? `From (${data.min_date})` : "From Date"}
                    isDark={isDark}
                    compact={true}
                  />
                </div>
              </div>

              {/* To Date */}
              <div data-export-filter="to-date" style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                <span style={{ fontSize: '11px', fontWeight: 700, color: isDark ? '#94A3B8' : '#64748B', letterSpacing: '0.2px' }}>
                  To Date
                </span>
                <div style={{ width: '145px' }}>
                  <DatePickerField
                    value={toDate}
                    onChange={handleToDateChange}
                    placeholder={data?.max_date ? `To (${data.max_date})` : "To Date"}
                    isDark={isDark}
                    compact={true}
                  />
                </div>
              </div>

              {/* User Dropdown */}
              <div data-export-filter="user" style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                <span style={{ fontSize: '11px', fontWeight: 700, color: isDark ? '#94A3B8' : '#64748B', letterSpacing: '0.2px' }}>
                  User
                </span>
                <select
                  value={selectedUser}
                  onChange={handleUserChange}
                  disabled={isUserDisabled}
                  style={{
                    height: '34px',
                    padding: '0 10px',
                    borderRadius: '8px',
                    border: isDark ? '1px solid rgba(56, 189, 248, 0.35)' : '1px solid var(--border-color, #CBD5E1)',
                    background: isUserDisabled
                      ? (isDark ? 'rgba(15, 23, 42, 0.6)' : '#F1F5F9')
                      : (isDark ? '#0A1E31' : '#FFFFFF'),
                    color: isUserDisabled
                      ? (isDark ? '#64748B' : '#94A3B8')
                      : (isDark ? '#F1F5F9' : '#1E293B'),
                    fontSize: '12px',
                    fontWeight: 600,
                    outline: 'none',
                    cursor: isUserDisabled ? 'not-allowed' : 'pointer',
                    minWidth: '155px',
                    boxShadow: isDark ? '0 1px 3px rgba(0,0,0,0.35)' : '0 1px 2px rgba(0,0,0,0.06)',
                    boxSizing: 'border-box'
                  }}
                >
                  {isUserDisabled ? (
                    <option value="ALL">Not Available</option>
                  ) : (
                    <>
                      <option value="ALL">{allUserOptionLabel}</option>
                      {activeUsers?.map(u => (
                        <option key={u} value={u}>{u}</option>
                      ))}
                    </>
                  )}
                </select>
              </div>

              {/* Category Dropdown */}
              <div data-export-filter="category" style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                <span style={{ fontSize: '11px', fontWeight: 700, color: isDark ? '#94A3B8' : '#64748B', letterSpacing: '0.2px' }}>
                  Category
                </span>
                <LocalSelectDropdown
                  label=""
                  value={monthlyLocalCategory}
                  options={CATEGORY_OPTIONS}
                  onChange={(val) => setMonthlyLocalCategory(val)}
                  isDark={isDark}
                  minWidth="145px"
                />
              </div>

              {/* Metric Dropdown */}
              <div data-export-filter="metric" style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                <span style={{ fontSize: '11px', fontWeight: 700, color: isDark ? '#94A3B8' : '#64748B', letterSpacing: '0.2px' }}>
                  Metric
                </span>
                <LocalSelectDropdown
                  label=""
                  value={monthlyLocalMetric}
                  options={METRIC_OPTIONS}
                  onChange={(val) => setMonthlyLocalMetric(val)}
                  isDark={isDark}
                  minWidth="135px"
                />
              </div>
            </div>

            {/* Top-Right Controls: [ Productivity Chart ] [ Field Markup vs Spoolgen ]   [ Month Wise ] [ User Wise ] */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '12px'
            }}>
              {/* CHART VIEW buttons: [ Productivity Chart ] [ Field Markup vs Spoolgen ] */}
              <div style={{
                display: 'inline-flex',
                alignItems: 'center',
                background: isDark ? '#071522' : 'var(--bg-input, #F1F5F9)',
                padding: '3px',
                borderRadius: '8px',
                border: isDark ? '1px solid rgba(56, 189, 248, 0.25)' : '1px solid var(--border-color, #CBD5E1)',
                gap: '4px'
              }}>
                <SegmentedButton
                  active={chartView === 'productivity'}
                  onClick={() => handleChartViewSelect('productivity')}
                  isDark={isDark}
                  title="View 3D Stacked Productivity Chart"
                  style={{ padding: '0 14px', height: '30px', fontSize: '11.5px', borderRadius: '6px', whiteSpace: 'nowrap' }}
                >
                  Productivity Chart
                </SegmentedButton>
                <SegmentedButton
                  active={chartView === 'fmr_vs_spoolgen' || chartView === 'plan_vs_actual'}
                  onClick={() => handleChartViewSelect('fmr_vs_spoolgen')}
                  isDark={isDark}
                  title="View Field Markup vs Spoolgen Month Wise Activity Chart"
                  style={{ padding: '0 14px', height: '30px', fontSize: '11.5px', borderRadius: '6px', whiteSpace: 'nowrap' }}
                >
                  Field Markup vs Spoolgen
                </SegmentedButton>
              </div>

              {/* Grouping Toggle: [ Month Wise ] [ User Wise ] */}
              <div style={{
                display: 'inline-flex',
                alignItems: 'center',
                background: isDark ? '#071522' : 'var(--bg-input, #F1F5F9)',
                padding: '3px',
                borderRadius: '8px',
                border: isDark ? '1px solid rgba(56, 189, 248, 0.25)' : '1px solid var(--border-color, #CBD5E1)',
                gap: '4px'
              }}>
                <SegmentedButton
                  active={summaryViewMode === 'month_wise'}
                  onClick={() => handleGroupingModeChange('month_wise')}
                  isDark={isDark}
                  title="View Monthly Productivity aggregated by month"
                  style={{ padding: '0 14px', height: '30px', fontSize: '11.5px', borderRadius: '6px', whiteSpace: 'nowrap' }}
                >
                  Month Wise
                </SegmentedButton>
                <SegmentedButton
                  active={summaryViewMode === 'user_wise'}
                  onClick={() => handleGroupingModeChange('user_wise')}
                  isDark={isDark}
                  title="View Monthly Productivity aggregated by user"
                  style={{ padding: '0 14px', height: '30px', fontSize: '11.5px', borderRadius: '6px', whiteSpace: 'nowrap' }}
                >
                  User Wise
                </SegmentedButton>
              </div>
            </div>
          </div>

          {/* Centered Activity Filter Group - ONLY SHOWN WHEN Productivity Chart is active */}
          {chartView === 'productivity' && (
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '100%',
              boxSizing: 'border-box'
            }}>
              <div style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: 'fit-content',
                maxWidth: '100%',
                background: isDark ? '#071522' : 'var(--bg-input, #F1F5F9)',
                padding: '3px',
                borderRadius: '8px',
                border: isDark ? '1px solid rgba(56, 189, 248, 0.25)' : '1px solid var(--border-color, #CBD5E1)',
                gap: '4px',
                flexWrap: 'wrap',
                boxSizing: 'border-box'
              }}>
                {USER_PRODUCTIVITY_ACTIVITIES.map((act) => {
                  const currentSelected = activity || monthlyLocalActivity || 'rel';
                  const isActSelected = currentSelected === act.id;
                  return (
                    <SegmentedButton
                      key={act.id}
                      active={isActSelected}
                      onClick={() => handleActivitySelect(act.id)}
                      isDark={isDark}
                      title={`Filter to ${act.label}`}
                      style={{
                        padding: '0 14px',
                        height: '30px',
                        fontSize: '11.5px',
                        borderRadius: '6px',
                        whiteSpace: 'nowrap'
                      }}
                    >
                      {act.label}
                    </SegmentedButton>
                  );
                })}
              </div>
            </div>
          )}

          {/* ROW 4: Selected Activity Badge (Centered)
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            width: '100%',
            paddingTop: '2px'
          }}>
            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              fontSize: '11.5px',
              fontWeight: 700,
              color: isDark ? '#38BDF8' : '#0284C7',
              background: isDark ? 'rgba(56, 189, 248, 0.10)' : 'rgba(2, 132, 199, 0.08)',
              padding: '4px 14px',
              borderRadius: '6px',
              border: isDark ? '1px solid rgba(56, 189, 248, 0.25)' : '1px solid rgba(2, 132, 199, 0.20)'
            }}>
              <span style={{ display: 'inline-block', width: '6px', height: '6px', borderRadius: '50%', background: '#38BDF8' }} />
              <span>
                {chartView === 'productivity'
                  ? `${USER_PRODUCTIVITY_ACTIVITIES.find(a => a.id === (activity || monthlyLocalActivity || 'rel'))?.label || 'Engg Released ISO'} • Productivity Chart`
                  : `Field Markup vs Spoolgen • ${fmrVsSpoolgenProcessedData.activityName} • Month Wise`}
              </span>
            </div>
          </div> */}

          {/* Date Range Error Warning Banner */}
          {dateRangeError && (
            <div style={{
              padding: '8px 14px',
              background: 'rgba(239, 68, 68, 0.1)',
              border: '1px solid rgba(239, 68, 68, 0.3)',
              borderRadius: '8px',
              color: '#EF4444',
              fontSize: '12.5px',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              marginTop: '2px'
            }}>
              <span>⚠️</span>
              <span>{dateRangeError}</span>
            </div>
          )}
        </div>

        {/* Combined Chart + Excel-Style Data Table Component */}
        <div
          ref={summaryChartContainerRef}
          style={{
            width: '100%',
            position: 'relative',
            overflowX: 'auto',
            overflowY: 'hidden',
            borderRadius: '12px',
            border: isDark ? '1px solid rgba(56, 189, 248, 0.20)' : '1px solid var(--border-color)',
            background: isDark ? '#0B2033' : 'var(--bg-card)'
          }}
        >
          {/* VIEW A: FIELD MARKUP RECEIVED VS SPOOLGEN COMPLETED INCHDIA */}
          {(chartView === 'fmr_vs_spoolgen' || chartView === 'plan_vs_actual') ? (
            <>
              {isFmrVsSpoolgenLoading && fmrVsSpoolgenProcessedData.data.length > 0 && (
                <>
                  <div style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    right: 0,
                    height: '3px',
                    zIndex: 30,
                    overflow: 'hidden',
                    borderRadius: '12px 12px 0 0',
                    background: isDark ? 'rgba(56, 189, 248, 0.15)' : 'rgba(2, 132, 199, 0.12)'
                  }}>
                    <div style={{
                      width: '40%',
                      height: '100%',
                      background: 'linear-gradient(90deg, transparent, #38BDF8, transparent)',
                      animation: 'chartShimmer 1.2s infinite ease-in-out'
                    }} />
                  </div>
                  <div style={{
                    position: 'absolute',
                    top: '12px',
                    right: '18px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    background: isDark ? 'rgba(7, 24, 39, 0.88)' : 'rgba(255, 255, 255, 0.92)',
                    border: isDark ? '1px solid rgba(56, 189, 248, 0.3)' : '1px solid rgba(2, 132, 199, 0.25)',
                    padding: '3px 10px',
                    borderRadius: '6px',
                    fontSize: '11px',
                    fontWeight: 700,
                    color: isDark ? '#38BDF8' : '#0284C7',
                    zIndex: 25,
                    backdropFilter: 'blur(4px)',
                    boxShadow: '0 2px 8px rgba(0,0,0,0.15)'
                  }}>
                    <Loader2 size={13} className="spin" style={{ color: '#38BDF8' }} />
                    <span>Updating...</span>
                  </div>
                </>
              )}
              {isFmrVsSpoolgenLoading && fmrVsSpoolgenProcessedData.data.length === 0 && (
                <div
                  className="ui-loading-overlay"
                  style={{
                    position: 'absolute',
                    inset: 0,
                    background: isDark ? 'rgba(11, 32, 51, 0.75)' : 'rgba(255, 255, 255, 0.65)',
                    backdropFilter: 'blur(2px)',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    zIndex: 20,
                    borderRadius: '12px',
                    gap: '8px'
                  }}>
                  <Loader2 size={26} className="spin" style={{ color: '#38BDF8' }} />
                  <span style={{ fontSize: '13px', fontWeight: 700, color: isDark ? '#E2E8F0' : 'var(--text-secondary)' }}>
                    Updating Field Markup vs Spoolgen Summary...
                  </span>
                </div>
              )}

              {fmrVsSpoolgenProcessedData.data.length > 0 ? (
                <div style={{
                  width: fmrVsSpoolgenProcessedData.data.length > 8 ? `${160 + fmrVsSpoolgenProcessedData.data.length * 100 + 100}px` : '100%',
                  minWidth: '100%',
                  display: 'flex',
                  flexDirection: 'column'
                }}>
                  {/* Notice Banner / Sub-Header inside Chart Container */}
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '12px 18px 6px 18px',
                    flexWrap: 'wrap',
                    gap: '10px'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span style={{
                        fontSize: '13px',
                        fontWeight: 800,
                        color: isDark ? '#F1F5F9' : '#0F172A',
                        letterSpacing: '-0.2px'
                      }}>
                        Field Markup Received vs Spoolgen Completed - {summaryViewMode === 'user_wise' ? 'User Wise' : 'Month Wise'}
                      </span>
                      <span style={{
                        fontSize: '11px',
                        fontWeight: 700,
                        color: isDark ? '#94A3B8' : '#64748B',
                        background: isDark ? 'rgba(56, 189, 248, 0.12)' : '#F1F5F9',
                        padding: '2px 8px',
                        borderRadius: '4px'
                      }}>
                        {projectName || 'Current Project'} • {fromDate || 'Start'} → {toDate || 'End'}
                      </span>
                    </div>
                  </div>

                  {/* Dual-Axis Comparison Chart (Monthly/User InchDia Bars + Cumulative Lines) */}
                  <div
                    className="ui-chart-reveal"
                    style={{
                      width: '100%',
                      height: '420px',
                      background: isDark
                        ? 'linear-gradient(180deg, #071827 0%, #0A1E31 55%, #071522 100%)'
                        : 'linear-gradient(180deg, #FFFFFF 0%, #F8FAFC 60%, #F1F5F9 100%)',
                      position: 'relative'
                    }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart
                        data={fmrVsSpoolgenProcessedData.data}
                        margin={{
                          top: 24,
                          right: 48,
                          left: 24,
                          bottom: summaryChartBottomMargin
                        }}
                        barCategoryGap={fmrVsSpoolgenProcessedData.data.length > 8 ? '20%' : '30%'}
                      >
                        <defs>
                          <linearGradient id="fmr-bar-orange" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#FB923C" />
                            <stop offset="100%" stopColor="#EA580C" />
                          </linearGradient>
                          <linearGradient id="spool-bar-blue" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#60A5FA" />
                            <stop offset="100%" stopColor="#2563EB" />
                          </linearGradient>
                        </defs>

                        <CartesianGrid
                          strokeDasharray="3 3"
                          vertical={false}
                          stroke={isDark ? "rgba(148, 163, 184, 0.14)" : "#E2E8F0"}
                        />

                        <XAxis
                          dataKey="label"
                          stroke={isDark ? "rgba(148, 163, 184, 0.35)" : "#CBD5E1"}
                          tick={{
                            fontSize: 11.5,
                            fontWeight: 700,
                            fill: isDark ? '#E5EEF8' : 'var(--text-primary, #0F172A)',
                            textAnchor: summaryChartAnchor
                          }}
                          tickMargin={10}
                          interval={0}
                          angle={summaryChartAngle}
                          height={summaryChartXAxisHeight}
                        />

                        {/* Left Y-Axis: Monthly/User InchDia */}
                        <YAxis
                          yAxisId="left"
                          orientation="left"
                          stroke={isDark ? "rgba(148, 163, 184, 0.35)" : "#CBD5E1"}
                          tick={{
                            fontSize: 11,
                            fontWeight: 600,
                            fill: isDark ? '#94A3B8' : '#64748B'
                          }}
                          tickFormatter={(v) => formatNumber(v, 0)}
                          label={{
                            value: summaryViewMode === 'user_wise' ? 'User InchDia' : 'Monthly InchDia',
                            angle: -90,
                            position: 'insideLeft',
                            style: {
                              fill: isDark ? '#94A3B8' : '#64748B',
                              fontSize: 11,
                              fontWeight: 700,
                              textAnchor: 'middle'
                            },
                            offset: 0
                          }}
                        />

                        {/* Right Y-Axis: Cumulative InchDia */}
                        <YAxis
                          yAxisId="right"
                          orientation="right"
                          stroke={isDark ? "rgba(148, 163, 184, 0.35)" : "#CBD5E1"}
                          tick={{
                            fontSize: 11,
                            fontWeight: 600,
                            fill: isDark ? '#94A3B8' : '#64748B'
                          }}
                          tickFormatter={(v) => formatNumber(v, 0)}
                          label={{
                            value: 'Cumulative InchDia',
                            angle: 90,
                            position: 'insideRight',
                            style: {
                              fill: isDark ? '#94A3B8' : '#64748B',
                              fontSize: 11,
                              fontWeight: 700,
                              textAnchor: 'middle'
                            },
                            offset: 0
                          }}
                        />

                        <Tooltip
                          content={({ active, payload, label }) => {
                            if (!active || !payload || !payload.length) return null;
                            const itemData = payload[0]?.payload || {};
                            return (
                              <div style={{
                                background: isDark ? '#071827' : '#FFFFFF',
                                border: isDark ? '1px solid rgba(56, 189, 248, 0.35)' : '1px solid #CBD5E1',
                                borderRadius: '8px',
                                padding: '10px 14px',
                                boxShadow: '0 4px 12px rgba(0,0,0,0.25)',
                                fontSize: '12px',
                                color: isDark ? '#F1F5F9' : '#0F172A',
                                minWidth: '240px'
                              }}>
                                <div style={{
                                  fontWeight: 800,
                                  marginBottom: '8px',
                                  borderBottom: isDark ? '1px solid rgba(255,255,255,0.1)' : '1px solid #E2E8F0',
                                  paddingBottom: '4px',
                                  color: isDark ? '#38BDF8' : '#0284C7',
                                  display: 'flex',
                                  justifyContent: 'space-between'
                                }}>
                                  <span>{label}</span>
                                  <span style={{ fontSize: '10.5px', color: isDark ? '#94A3B8' : '#64748B' }}>
                                    {summaryViewMode === 'user_wise' ? 'User Details' : 'Monthly Comparison'}
                                  </span>
                                </div>

                                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '14px' }}>
                                    <span style={{ color: '#EA580C', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '6px' }}>
                                      <span style={{ width: '8px', height: '8px', borderRadius: '2px', background: '#EA580C', display: 'inline-block' }} />
                                      Field Markup Received:
                                    </span>
                                    <span style={{ fontWeight: 800 }}>{formatNumber(itemData.field_markup, 2)}</span>
                                  </div>

                                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '14px' }}>
                                    <span style={{ color: '#2563EB', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '6px' }}>
                                      <span style={{ width: '8px', height: '8px', borderRadius: '2px', background: '#2563EB', display: 'inline-block' }} />
                                      Spoolgen Completed:
                                    </span>
                                    <span style={{ fontWeight: 800 }}>{formatNumber(itemData.spoolgen, 2)}</span>
                                  </div>

                                  <div style={{ height: '1px', background: isDark ? 'rgba(255,255,255,0.08)' : '#E2E8F0', margin: '4px 0' }} />

                                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '14px' }}>
                                    <span style={{ color: '#FB923C', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px' }}>
                                      <span style={{ width: '10px', height: '2px', background: '#FB923C', display: 'inline-block' }} />
                                      Field Markup (Cum.):
                                    </span>
                                    <span style={{ fontWeight: 800 }}>{formatNumber(itemData.field_markup_cumulative, 2)}</span>
                                  </div>

                                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '14px' }}>
                                    <span style={{ color: '#60A5FA', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '6px' }}>
                                      <span style={{ width: '10px', height: '2px', background: '#60A5FA', display: 'inline-block' }} />
                                      Spoolgen (Cum.):
                                    </span>
                                    <span style={{ fontWeight: 800 }}>{formatNumber(itemData.spoolgen_cumulative, 2)}</span>
                                  </div>
                                </div>
                              </div>
                            );
                          }}
                        />

                        <Legend
                          verticalAlign="top"
                          align="center"
                          wrapperStyle={{
                            paddingBottom: '16px',
                            fontSize: '12px',
                            fontWeight: 700
                          }}
                          formatter={(value) => {
                            let color = isDark ? '#E2E8F0' : '#1E293B';
                            if (value === 'Field Markup Received') color = isDark ? '#FB923C' : '#EA580C';
                            else if (value === 'Spoolgen Completed') color = isDark ? '#60A5FA' : '#2563EB';
                            else if (value.includes('Cumulative') && value.includes('Field Markup')) color = isDark ? '#FDBA74' : '#C2410C';
                            else if (value.includes('Cumulative') && value.includes('Spoolgen')) color = isDark ? '#93C5FD' : '#1D4ED8';
                            return <span style={{ color, marginRight: '14px' }}>{value}</span>;
                          }}
                        />

                        {/* Orange Bar: Field Markup Received */}
                        <Bar
                          yAxisId="left"
                          dataKey="field_markup"
                          name="Field Markup Received"
                          fill="url(#fmr-bar-orange)"
                          radius={[4, 4, 0, 0]}
                          maxBarSize={38}
                          isAnimationActive={true}
                          animationDuration={320}
                          animationEasing="ease-out"
                        >
                          <LabelList
                            dataKey="field_markup"
                            position="top"
                            formatter={(v) => (v > 0 ? (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : formatNumber(v, 0)) : '')}
                            style={{
                              fontSize: '10px',
                              fontWeight: 700,
                              fill: isDark ? '#FB923C' : '#EA580C'
                            }}
                          />
                        </Bar>

                        {/* Blue Bar: Spoolgen Completed */}
                        <Bar
                          yAxisId="left"
                          dataKey="spoolgen"
                          name="Spoolgen Completed"
                          fill="url(#spool-bar-blue)"
                          radius={[4, 4, 0, 0]}
                          maxBarSize={38}
                          isAnimationActive={true}
                          animationDuration={320}
                          animationEasing="ease-out"
                        >
                          <LabelList
                            dataKey="spoolgen"
                            position="top"
                            formatter={(v) => (v > 0 ? (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : formatNumber(v, 0)) : '')}
                            style={{
                              fontSize: '10px',
                              fontWeight: 700,
                              fill: isDark ? '#60A5FA' : '#2563EB'
                            }}
                          />
                        </Bar>

                        {/* Orange Line: Field Markup Received (Cumulative) */}
                        <Line
                          yAxisId="right"
                          type="monotone"
                          dataKey="field_markup_cumulative"
                          name="Field Markup Received (Cumulative)"
                          stroke="#EA580C"
                          strokeWidth={2.5}
                          dot={{ r: 3.5, fill: '#EA580C', stroke: isDark ? '#071827' : '#FFFFFF', strokeWidth: 1.5 }}
                          activeDot={{ r: 6 }}
                          connectNulls={true}
                          isAnimationActive={true}
                          animationDuration={320}
                          animationEasing="ease-out"
                        />

                        {/* Blue Line: Spoolgen Completed (Cumulative) */}
                        <Line
                          yAxisId="right"
                          type="monotone"
                          dataKey="spoolgen_cumulative"
                          name="Spoolgen Completed (Cumulative)"
                          stroke="#2563EB"
                          strokeWidth={2.5}
                          dot={{ r: 3.5, fill: '#2563EB', stroke: isDark ? '#071827' : '#FFFFFF', strokeWidth: 1.5 }}
                          activeDot={{ r: 6 }}
                          connectNulls={true}
                          isAnimationActive={true}
                          animationDuration={320}
                          animationEasing="ease-out"
                        />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>

                  {/* Detailed 4-Row Comparison Table below chart */}
                  <div style={{
                    width: '100%',
                    overflowX: 'auto',
                    borderTop: isDark ? '1px solid rgba(56, 189, 248, 0.20)' : '1px solid #CBD5E1',
                    background: isDark ? '#071827' : '#FFFFFF'
                  }}>
                    <table style={{
                      width: '100%',
                      borderCollapse: 'collapse',
                      fontSize: '12px',
                      textAlign: 'center'
                    }}>
                      <thead>
                        <tr style={{
                          background: isDark ? '#0A1E31' : '#F1F5F9',
                          borderBottom: isDark ? '1px solid rgba(56, 189, 248, 0.25)' : '1px solid #CBD5E1'
                        }}>
                          <th style={{
                            padding: '9px 12px',
                            textAlign: 'left',
                            fontWeight: 800,
                            color: isDark ? '#93C5FD' : '#1E293B',
                            minWidth: '250px',
                            borderRight: isDark ? '1px solid rgba(56, 189, 248, 0.15)' : '1px solid #E2E8F0',
                            position: 'sticky',
                            left: 0,
                            background: isDark ? '#0A1E31' : '#F1F5F9',
                            zIndex: 5
                          }}>
                            {summaryViewMode === 'user_wise' ? 'Activity / User' : 'Activity / Metric'}
                          </th>
                          {fmrVsSpoolgenProcessedData.data.map((item, idx) => (
                            <th key={idx} style={{
                              padding: '9px 10px',
                              textAlign: 'center',
                              fontWeight: 800,
                              color: isDark ? '#F1F5F9' : '#0F172A',
                              minWidth: '95px',
                              borderRight: isDark ? '1px solid rgba(56, 189, 248, 0.15)' : '1px solid #E2E8F0'
                            }}>
                              {item.label}
                            </th>
                          ))}
                          <th style={{
                            padding: '9px 12px',
                            textAlign: 'center',
                            fontWeight: 800,
                            color: isDark ? '#38BDF8' : '#0284C7',
                            minWidth: '110px',
                            background: isDark ? 'rgba(2, 132, 199, 0.12)' : 'rgba(2, 132, 199, 0.06)'
                          }}>
                            Total
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {/* Row 1: Field Markup Received (Monthly/User) */}
                        <tr style={{
                          borderBottom: isDark ? '1px solid rgba(56, 189, 248, 0.10)' : '1px solid #F1F5F9'
                        }}>
                          <td style={{
                            padding: '8px 12px',
                            textAlign: 'left',
                            fontWeight: 700,
                            color: isDark ? '#FB923C' : '#EA580C',
                            borderRight: isDark ? '1px solid rgba(56, 189, 248, 0.15)' : '1px solid #E2E8F0',
                            position: 'sticky',
                            left: 0,
                            background: isDark ? '#071827' : '#FFFFFF',
                            zIndex: 5
                          }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <span style={{
                                display: 'inline-block',
                                width: '10px',
                                height: '10px',
                                borderRadius: '2px',
                                background: '#EA580C'
                              }} />
                              <span>Field Markup Received</span>
                            </div>
                          </td>
                          {fmrVsSpoolgenProcessedData.data.map((item, idx) => (
                            <td key={idx} style={{
                              padding: '8px 10px',
                              borderRight: isDark ? '1px solid rgba(56, 189, 248, 0.10)' : '1px solid #F1F5F9',
                              color: isDark ? '#F1F5F9' : '#334155',
                              fontWeight: 600
                            }}>
                              {item.field_markup > 0 ? formatNumber(item.field_markup, 2) : '-'}
                            </td>
                          ))}
                          <td style={{
                            padding: '8px 12px',
                            fontWeight: 800,
                            color: isDark ? '#FB923C' : '#EA580C',
                            background: isDark ? 'rgba(234, 88, 12, 0.12)' : 'rgba(234, 88, 12, 0.05)'
                          }}>
                            {formatNumber(fmrVsSpoolgenProcessedData.totalFieldMarkup, 2)}
                          </td>
                        </tr>

                        {/* Row 2: Spoolgen Completed (Monthly/User) */}
                        <tr style={{
                          borderBottom: isDark ? '1px solid rgba(56, 189, 248, 0.10)' : '1px solid #F1F5F9'
                        }}>
                          <td style={{
                            padding: '8px 12px',
                            textAlign: 'left',
                            fontWeight: 700,
                            color: isDark ? '#60A5FA' : '#2563EB',
                            borderRight: isDark ? '1px solid rgba(56, 189, 248, 0.15)' : '1px solid #E2E8F0',
                            position: 'sticky',
                            left: 0,
                            background: isDark ? '#071827' : '#FFFFFF',
                            zIndex: 5
                          }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <span style={{
                                display: 'inline-block',
                                width: '10px',
                                height: '10px',
                                borderRadius: '2px',
                                background: '#2563EB'
                              }} />
                              <span>Spoolgen Completed</span>
                            </div>
                          </td>
                          {fmrVsSpoolgenProcessedData.data.map((item, idx) => (
                            <td key={idx} style={{
                              padding: '8px 10px',
                              borderRight: isDark ? '1px solid rgba(56, 189, 248, 0.10)' : '1px solid #F1F5F9',
                              color: isDark ? '#F1F5F9' : '#334155',
                              fontWeight: 600
                            }}>
                              {item.spoolgen > 0 ? formatNumber(item.spoolgen, 2) : '-'}
                            </td>
                          ))}
                          <td style={{
                            padding: '8px 12px',
                            fontWeight: 800,
                            color: isDark ? '#60A5FA' : '#2563EB',
                            background: isDark ? 'rgba(37, 99, 235, 0.12)' : 'rgba(37, 99, 235, 0.05)'
                          }}>
                            {formatNumber(fmrVsSpoolgenProcessedData.totalSpoolgen, 2)}
                          </td>
                        </tr>

                        {/* Row 3: Field Markup Received (Cumulative) */}
                        <tr style={{
                          borderBottom: isDark ? '1px solid rgba(56, 189, 248, 0.10)' : '1px solid #F1F5F9'
                        }}>
                          <td style={{
                            padding: '8px 12px',
                            textAlign: 'left',
                            fontWeight: 700,
                            color: isDark ? '#FDBA74' : '#C2410C',
                            borderRight: isDark ? '1px solid rgba(56, 189, 248, 0.15)' : '1px solid #E2E8F0',
                            position: 'sticky',
                            left: 0,
                            background: isDark ? '#071827' : '#FFFFFF',
                            zIndex: 5
                          }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '12px' }}>
                                <span style={{
                                  display: 'inline-block',
                                  width: '12px',
                                  height: '2px',
                                  background: '#EA580C'
                                }} />
                              </div>
                              <span>Field Markup Received (Cumulative)</span>
                            </div>
                          </td>
                          {fmrVsSpoolgenProcessedData.data.map((item, idx) => (
                            <td key={idx} style={{
                              padding: '8px 10px',
                              borderRight: isDark ? '1px solid rgba(56, 189, 248, 0.10)' : '1px solid #F1F5F9',
                              color: isDark ? '#CBD5E1' : '#475569'
                            }}>
                              {formatNumber(item.field_markup_cumulative, 2)}
                            </td>
                          ))}
                          <td style={{
                            padding: '8px 12px',
                            fontWeight: 800,
                            color: isDark ? '#FDBA74' : '#C2410C',
                            background: isDark ? 'rgba(234, 88, 12, 0.12)' : 'rgba(234, 88, 12, 0.05)'
                          }}>
                            {formatNumber(fmrVsSpoolgenProcessedData.totalFieldMarkup, 2)}
                          </td>
                        </tr>

                        {/* Row 4: Spoolgen Completed (Cumulative) */}
                        <tr>
                          <td style={{
                            padding: '8px 12px',
                            textAlign: 'left',
                            fontWeight: 700,
                            color: isDark ? '#93C5FD' : '#1D4ED8',
                            borderRight: isDark ? '1px solid rgba(56, 189, 248, 0.15)' : '1px solid #E2E8F0',
                            position: 'sticky',
                            left: 0,
                            background: isDark ? '#071827' : '#FFFFFF',
                            zIndex: 5
                          }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '12px' }}>
                                <span style={{
                                  display: 'inline-block',
                                  width: '12px',
                                  height: '2px',
                                  background: '#2563EB'
                                }} />
                              </div>
                              <span>Spoolgen Completed (Cumulative)</span>
                            </div>
                          </td>
                          {fmrVsSpoolgenProcessedData.data.map((item, idx) => (
                            <td key={idx} style={{
                              padding: '8px 10px',
                              borderRight: isDark ? '1px solid rgba(56, 189, 248, 0.10)' : '1px solid #F1F5F9',
                              color: isDark ? '#CBD5E1' : '#475569'
                            }}>
                              {formatNumber(item.spoolgen_cumulative, 2)}
                            </td>
                          ))}
                          <td style={{
                            padding: '8px 12px',
                            fontWeight: 800,
                            color: isDark ? '#93C5FD' : '#1D4ED8',
                            background: isDark ? 'rgba(37, 99, 235, 0.12)' : 'rgba(37, 99, 235, 0.05)'
                          }}>
                            {formatNumber(fmrVsSpoolgenProcessedData.totalSpoolgen, 2)}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : (
                <div style={{
                  height: '360px',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: isDark ? '#94A3B8' : 'var(--text-muted)',
                  fontSize: '13.5px',
                  fontWeight: 600,
                  gap: '10px'
                }}>
                  {isFmrVsSpoolgenLoading ? (
                    <Loader2 size={38} className="spin" style={{ color: '#38BDF8' }} />
                  ) : (
                    <Database size={38} style={{ color: isDark ? '#64748B' : 'var(--text-muted)', opacity: 0.6 }} />
                  )}
                  <div style={{ fontSize: '15px', fontWeight: 700, color: isDark ? '#F1F5F9' : 'var(--text-primary)' }}>
                    {isFmrVsSpoolgenLoading
                      ? 'Calculating Field Markup vs Spoolgen InchDia...'
                      : 'No Field Markup or Spoolgen Data Available for Selected Period'}
                  </div>
                  <div style={{ fontSize: '12.5px', color: isDark ? '#94A3B8' : 'var(--text-muted)' }}>
                    {isFmrVsSpoolgenLoading ? 'Aggregating monthly activity data...' : 'No records match the selected date range.'}
                  </div>
                </div>
              )}
            </>
          ) : (
            /* VIEW B: EXISTING 3D STACKED PRODUCTIVITY CHART & DATA TABLE */
            <>
              {(isMonthlyLoading || isLoading) && activeSummaryData.length > 0 && (
                <>
                  <div style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    right: 0,
                    height: '3px',
                    zIndex: 30,
                    overflow: 'hidden',
                    borderRadius: '12px 12px 0 0',
                    background: isDark ? 'rgba(56, 189, 248, 0.15)' : 'rgba(2, 132, 199, 0.12)'
                  }}>
                    <div style={{
                      width: '40%',
                      height: '100%',
                      background: 'linear-gradient(90deg, transparent, #38BDF8, transparent)',
                      animation: 'chartShimmer 1.2s infinite ease-in-out'
                    }} />
                  </div>
                  <div style={{
                    position: 'absolute',
                    top: '12px',
                    right: '18px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    background: isDark ? 'rgba(7, 24, 39, 0.88)' : 'rgba(255, 255, 255, 0.92)',
                    border: isDark ? '1px solid rgba(56, 189, 248, 0.3)' : '1px solid rgba(2, 132, 199, 0.25)',
                    padding: '3px 10px',
                    borderRadius: '6px',
                    fontSize: '11px',
                    fontWeight: 700,
                    color: isDark ? '#38BDF8' : '#0284C7',
                    zIndex: 25,
                    backdropFilter: 'blur(4px)',
                    boxShadow: '0 2px 8px rgba(0,0,0,0.15)'
                  }}>
                    <Loader2 size={13} className="spin" style={{ color: '#38BDF8' }} />
                    <span>Updating...</span>
                  </div>
                </>
              )}
              {isLoading && activeSummaryData.length === 0 && (
                <div style={{
                  position: 'absolute',
                  inset: 0,
                  background: isDark ? 'rgba(11, 32, 51, 0.75)' : 'rgba(255, 255, 255, 0.65)',
                  backdropFilter: 'blur(2px)',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  zIndex: 20,
                  borderRadius: '12px',
                  gap: '8px'
                }}>
                  <Loader2 size={26} className="spin" style={{ color: '#38BDF8' }} />
                  <span style={{ fontSize: '13px', fontWeight: 700, color: isDark ? '#E2E8F0' : 'var(--text-secondary)' }}>
                    Updating Productivity Summary...
                  </span>
                </div>
              )}

              {activeSummaryData.length > 0 ? (
                <div style={{
                  width: summaryChartWidth,
                  minWidth: '100%',
                  display: 'flex',
                  flexDirection: 'column'
                }}>
                  {/* 1. 3D Stacked Rectangular Tower Chart Plot (Master Design from Second Reference) */}
                  <div
                    className="chart-stacked-tower-plot ui-chart-reveal"
                    style={{
                      width: '100%',
                      height: '420px',
                      background: isDark
                        ? 'radial-gradient(circle at 10% 20%, rgba(6, 182, 212, 0.12) 0%, transparent 40%), radial-gradient(circle at 90% 80%, rgba(37, 99, 235, 0.10) 0%, transparent 40%), linear-gradient(180deg, #071827 0%, #0A1E31 55%, #071522 100%)'
                        : 'linear-gradient(180deg, #FFFFFF 0%, #F8FAFC 60%, #F1F5F9 100%)',
                      borderRadius: '12px 12px 0 0',
                      border: isDark ? '1px solid rgba(56, 189, 248, 0.22)' : '1px solid var(--border-color, #E2E8F0)',
                      borderBottom: isDark ? '1px solid rgba(56, 189, 248, 0.30)' : '1px solid #CBD5E1',
                      position: 'relative',
                      overflow: 'hidden'
                    }}
                  >
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={chartDataWithStack}
                        margin={{
                          top: 36,
                          right: 48,
                          left: 48,
                          bottom: summaryChartBottomMargin
                        }}
                        barCategoryGap={chartDataWithStack.length > 8 ? '20%' : '30%'}
                      >
                        {/* SVG Defs for 3D Stacked Tower Rectangular Block Gradients */}
                        <defs>
                          {/* PCF 3D Gradients (Purple #9333EA) */}
                          <linearGradient id="tower-front-pcfs" x1="0%" y1="0%" x2="0%" y2="100%">
                            <stop offset="0%" stopColor="#A855F7" />
                            <stop offset="35%" stopColor="#9333EA" />
                            <stop offset="100%" stopColor="#6B21A8" />
                          </linearGradient>
                          <linearGradient id="tower-side-pcfs" x1="0%" y1="0%" x2="0%" y2="100%">
                            <stop offset="0%" stopColor="#7E22CE" />
                            <stop offset="100%" stopColor="#4C1D95" />
                          </linearGradient>

                          {/* ISO Sheets 3D Gradients (Blue #3B82F6) */}
                          <linearGradient id="tower-front-sheets" x1="0%" y1="0%" x2="0%" y2="100%">
                            <stop offset="0%" stopColor="#60A5FA" />
                            <stop offset="35%" stopColor="#3B82F6" />
                            <stop offset="100%" stopColor="#1D4ED8" />
                          </linearGradient>
                          <linearGradient id="tower-side-sheets" x1="0%" y1="0%" x2="0%" y2="100%">
                            <stop offset="0%" stopColor="#1E40AF" />
                            <stop offset="100%" stopColor="#172554" />
                          </linearGradient>

                          {/* Sum of InchDia 3D Gradients (Red/Coral #EF5350) */}
                          <linearGradient id="tower-front-inchdia" x1="0%" y1="0%" x2="0%" y2="100%">
                            <stop offset="0%" stopColor="#F87171" />
                            <stop offset="35%" stopColor="#EF5350" />
                            <stop offset="100%" stopColor="#B91C1C" />
                          </linearGradient>
                          <linearGradient id="tower-side-inchdia" x1="0%" y1="0%" x2="0%" y2="100%">
                            <stop offset="0%" stopColor="#B91C1C" />
                            <stop offset="100%" stopColor="#7F1D1D" />
                          </linearGradient>

                          {/* No. of Users 3D Gradients (Green #57B76A) */}
                          <linearGradient id="tower-front-users" x1="0%" y1="0%" x2="0%" y2="100%">
                            <stop offset="0%" stopColor="#4ADE80" />
                            <stop offset="35%" stopColor="#57B76A" />
                            <stop offset="100%" stopColor="#15803D" />
                          </linearGradient>
                          <linearGradient id="tower-side-users" x1="0%" y1="0%" x2="0%" y2="100%">
                            <stop offset="0%" stopColor="#15803D" />
                            <stop offset="100%" stopColor="#052E16" />
                          </linearGradient>

                          {/* Top Front Sheen Gradient */}
                          <linearGradient id="tower-block-sheen" x1="0%" y1="0%" x2="0%" y2="100%">
                            <stop offset="0%" stopColor="rgba(255, 255, 255, 0.45)" />
                            <stop offset="100%" stopColor="rgba(255, 255, 255, 0.0)" />
                          </linearGradient>
                        </defs>

                        {/* Subtle horizontal reference gridlines */}
                        <CartesianGrid
                          strokeDasharray="3 3"
                          vertical={false}
                          stroke={isDark ? "rgba(148, 163, 184, 0.14)" : "#E2E8F0"}
                          opacity={isDark ? 0.9 : 0.8}
                        />

                        <XAxis
                          dataKey="label"
                          stroke={isDark ? "rgba(148, 163, 184, 0.35)" : "#CBD5E1"}
                          tick={{
                            fontSize: 11.5,
                            fontWeight: 700,
                            fill: isDark ? '#E5EEF8' : 'var(--text-primary, #0F172A)',
                            textAnchor: summaryChartAnchor
                          }}
                          tickMargin={10}
                          interval={0}
                          angle={summaryChartAngle}
                          textAnchor={summaryChartAnchor}
                          dx={summaryChartAngle ? -4 : 0}
                          dy={summaryChartAngle ? 4 : 0}
                          height={summaryChartXAxisHeight}
                          label={{
                            value: summaryGroupingHeader,
                            position: 'insideBottom',
                            offset: summaryChartAngle ? -4 : -16,
                            style: {
                              textAnchor: 'middle',
                              fill: isDark ? '#93C5FD' : 'var(--text-secondary, #64748B)',
                              fontSize: 12,
                              fontWeight: 700
                            }
                          }}
                        />

                        {/* Proportional tower height axis */}
                        <YAxis
                          domain={[0, 300]}
                          hide={true}
                        />

                        {/* ONE SINGLE 3D STACKED TOWER PER MONTH / USER (Hover effects disabled) */}
                        <Bar
                          dataKey="visual_stack_total"
                          name="Productivity 3D Tower"
                          activeBar={false}
                          shape={(props) => (
                            <StackedTower3DShape
                              {...props}
                              maxValues={maxSummaryMetricValues}
                              isDark={isDark}
                              metricFilter={monthlyLocalMetric}
                            />
                          )}
                          maxBarSize={54}
                          isAnimationActive={true}
                          animationDuration={320}
                          animationEasing="ease-out"
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>

                  {/* 2. Excel-Style Lower Data Table */}
                  <div
                    className="table-excel-container"
                    style={{
                      width: '100%',
                      background: isDark ? '#071827' : '#FFFFFF',
                      borderRadius: '0 0 12px 12px',
                      overflowX: 'auto',
                      borderTop: 'none'
                    }}
                  >
                    <table
                      className="table-excel-data"
                      style={{
                        width: '100%',
                        borderCollapse: 'collapse',
                        fontSize: '12px',
                        textAlign: 'center'
                      }}
                    >
                      <thead>
                        <tr>
                          <th style={{
                            padding: '8px 12px',
                            textAlign: 'left',
                            background: isDark ? '#0D2740' : 'var(--bg-input, #F8FAFC)',
                            color: isDark ? '#93C5FD' : 'var(--text-primary)',
                            fontWeight: 800,
                            borderRight: isDark ? '1px solid rgba(56, 189, 248, 0.22)' : '1px solid var(--border-color)',
                            minWidth: '150px'
                          }}>
                            {summaryGroupingHeader}
                          </th>
                          {activeSummaryData.map((d, i) => (
                            <th
                              key={i}
                              style={{
                                padding: '8px 10px',
                                textAlign: 'center',
                                background: isDark ? '#0D2740' : 'var(--bg-input, #F8FAFC)',
                                color: isDark ? '#F1F5F9' : 'var(--text-primary)',
                                fontWeight: 800,
                                minWidth: '85px',
                                borderRight: isDark ? '1px solid rgba(56, 189, 248, 0.15)' : '1px solid var(--border-color)'
                              }}
                            >
                              {d.label}
                            </th>
                          ))}
                          <th style={{
                            padding: '8px 10px',
                            textAlign: 'center',
                            background: isDark ? '#0D2740' : 'var(--bg-input, #F8FAFC)',
                            color: isDark ? '#93C5FD' : 'var(--text-primary)',
                            fontWeight: 800,
                            borderRight: isDark ? '1px solid rgba(56, 189, 248, 0.22)' : '1px solid var(--border-color)'
                          }}>
                            Total
                          </th>
                          <th style={{
                            padding: '8px 10px',
                            textAlign: 'center',
                            background: isDark ? '#0D2740' : 'var(--bg-input, #F8FAFC)',
                            color: isDark ? '#93C5FD' : 'var(--text-primary)',
                            fontWeight: 800
                          }}>
                            Average
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {/* Row 0: No. of PCFs (Purple #9333EA) */}
                        {(monthlyLocalMetric === 'all' || monthlyLocalMetric === 'pcfs') && (
                          <tr>
                            <td className="metric-label-cell" style={{
                              padding: '8px 10px',
                              background: isDark ? '#0B2033' : undefined,
                              color: isDark ? '#CBD5E1' : undefined
                            }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <span style={{ display: 'inline-block', width: '9px', height: '9px', borderRadius: '2px', background: '#9333EA', flexShrink: 0 }} />
                                <span style={{ whiteSpace: 'nowrap' }}>No. of PCFs</span>
                              </div>
                            </td>
                            {activeSummaryData.map((item, idx) => (
                              <td key={idx} className="data-cell" style={{
                                background: isDark ? '#0B2033' : undefined,
                                color: isDark ? '#F1F5F9' : undefined
                              }}>
                                {item.pcfs !== null && item.pcfs !== undefined ? formatNumber(item.pcfs, 0) : '-'}
                              </td>
                            ))}
                            <td className="total-cell" style={{
                              color: isDark ? '#D8B4FE' : '#9333EA',
                              background: isDark ? 'rgba(147, 51, 234, 0.18)' : 'rgba(147, 51, 234, 0.05)',
                              fontWeight: 800
                            }}>
                              {formatNumber(totalPcfs, 0)}
                            </td>
                            <td className="avg-cell" style={{
                              color: isDark ? '#D8B4FE' : '#9333EA',
                              background: isDark ? 'rgba(147, 51, 234, 0.12)' : 'rgba(147, 51, 234, 0.03)',
                              fontWeight: 800
                            }}>
                              {avgPcfs !== null && avgPcfs !== undefined ? formatNumber(avgPcfs, 0) : '-'}
                            </td>
                          </tr>
                        )}

                        {/* Row 1: No. of ISO Sheets (Blue #3B82F6) */}
                        {(monthlyLocalMetric === 'all' || monthlyLocalMetric === 'sheets') && (
                          <tr>
                            <td className="metric-label-cell" style={{
                              padding: '8px 10px',
                              background: isDark ? '#0B2033' : undefined,
                              color: isDark ? '#CBD5E1' : undefined
                            }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <span style={{ display: 'inline-block', width: '9px', height: '9px', borderRadius: '2px', background: '#3B82F6', flexShrink: 0 }} />
                                <span style={{ whiteSpace: 'nowrap' }}>No. of ISO Sheets</span>
                              </div>
                            </td>
                            {activeSummaryData.map((item, idx) => (
                              <td key={idx} className="data-cell" style={{
                                background: isDark ? '#0B2033' : undefined,
                                color: isDark ? '#F1F5F9' : undefined
                              }}>
                                {item.sheets !== null && item.sheets !== undefined ? formatNumber(item.sheets, 0) : '-'}
                              </td>
                            ))}
                            <td className="total-cell" style={{
                              color: isDark ? '#93C5FD' : '#3B82F6',
                              background: isDark ? 'rgba(59, 130, 246, 0.18)' : 'rgba(59, 130, 246, 0.05)',
                              fontWeight: 800
                            }}>
                              {formatNumber(totalSheets, 0)}
                            </td>
                            <td className="avg-cell" style={{
                              color: isDark ? '#93C5FD' : '#3B82F6',
                              background: isDark ? 'rgba(59, 130, 246, 0.12)' : 'rgba(59, 130, 246, 0.03)',
                              fontWeight: 800
                            }}>
                              {avgSheets !== null && avgSheets !== undefined ? formatNumber(avgSheets, 0) : '-'}
                            </td>
                          </tr>
                        )}

                        {/* Row 2: Sum of InchDia (Red / Coral #EF5350) */}
                        {(monthlyLocalMetric === 'all' || monthlyLocalMetric === 'inch_dia') && (
                          <tr>
                            <td className="metric-label-cell" style={{
                              padding: '8px 10px',
                              background: isDark ? '#0B2033' : undefined,
                              color: isDark ? '#CBD5E1' : undefined
                            }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <span style={{ display: 'inline-block', width: '9px', height: '9px', borderRadius: '2px', background: '#EF5350', flexShrink: 0 }} />
                                <span style={{ whiteSpace: 'nowrap' }}>Sum of InchDia</span>
                              </div>
                            </td>
                            {activeSummaryData.map((item, idx) => (
                              <td key={idx} className="data-cell" style={{
                                background: isDark ? '#0B2033' : undefined,
                                color: isDark ? '#F1F5F9' : undefined
                              }}>
                                {item.inch_dia !== null && item.inch_dia !== undefined ? formatNumber(item.inch_dia, 2) : '-'}
                              </td>
                            ))}
                            <td className="total-cell" style={{
                              color: isDark ? '#FCA5A5' : '#EF5350',
                              background: isDark ? 'rgba(239, 83, 80, 0.18)' : 'rgba(239, 83, 80, 0.05)',
                              fontWeight: 800
                            }}>
                              {formatNumber(totalInchDia, 2)}
                            </td>
                            <td className="avg-cell" style={{
                              color: isDark ? '#FCA5A5' : '#EF5350',
                              background: isDark ? 'rgba(239, 83, 80, 0.12)' : 'rgba(239, 83, 80, 0.03)',
                              fontWeight: 800
                            }}>
                              {avgInchDia !== null && avgInchDia !== undefined ? formatNumber(avgInchDia, 2) : '-'}
                            </td>
                          </tr>
                        )}

                        {/* Row 3: No. of Users (Green #57B76A) */}
                        {(monthlyLocalMetric === 'all' || monthlyLocalMetric === 'users') && (
                          <tr>
                            <td className="metric-label-cell" style={{
                              padding: '8px 10px',
                              background: isDark ? '#0B2033' : undefined,
                              color: isDark ? '#CBD5E1' : undefined
                            }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <span style={{ display: 'inline-block', width: '9px', height: '9px', borderRadius: '2px', background: '#57B76A', flexShrink: 0 }} />
                                <span style={{ whiteSpace: 'nowrap' }}>No. of Users</span>
                              </div>
                            </td>
                            {activeSummaryData.map((item, idx) => (
                              <td key={idx} className="data-cell" style={{
                                background: isDark ? '#0B2033' : undefined,
                                color: isDark ? '#F1F5F9' : undefined
                              }}>
                                {!isUserColAvailable
                                  ? '-'
                                  : (summaryViewMode === 'user_wise'
                                      ? '1'
                                      : (item.users !== null && item.users !== undefined ? formatNumber(item.users, 0) : '-'))}
                              </td>
                            ))}
                            <td className="total-cell" style={{
                              color: isDark ? '#86EFAC' : '#57B76A',
                              background: isDark ? 'rgba(87, 183, 106, 0.18)' : 'rgba(87, 183, 106, 0.05)',
                              fontWeight: 800
                            }}>
                              {!isUserColAvailable ? '-' : formatNumber(totalUsers, 0)}
                            </td>
                            <td className="avg-cell" style={{
                              color: isDark ? '#86EFAC' : '#57B76A',
                              background: isDark ? 'rgba(87, 183, 106, 0.12)' : 'rgba(87, 183, 106, 0.03)',
                              fontWeight: 800
                            }}>
                              {!isUserColAvailable
                                ? '-'
                                : (summaryViewMode === 'user_wise' ? '1' : (avgUsers !== null && avgUsers !== undefined ? formatNumber(avgUsers, 1) : '-'))}
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : (
                <div style={{
                  height: '360px',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: isDark ? '#94A3B8' : 'var(--text-muted)',
                  fontSize: '13.5px',
                  fontWeight: 600,
                  gap: '10px'
                }}>
                  {(isLoading || isMonthlyLoading) ? (
                    <Loader2 size={38} className="spin" style={{ color: '#38BDF8' }} />
                  ) : (
                    <Database size={38} style={{ color: isDark ? '#64748B' : 'var(--text-muted)', opacity: 0.6 }} />
                  )}
                  <div style={{ fontSize: '15px', fontWeight: 700, color: isDark ? '#F1F5F9' : 'var(--text-primary)' }}>
                    {(isLoading || isMonthlyLoading)
                      ? 'Calculating Productivity Summary...'
                      : (isSingleDate
                          ? `No Productivity Data Available for ${singleDateDisplay || 'selected date'}`
                          : 'No Productivity Data Available')}
                  </div>
                  <div style={{ fontSize: '12.5px', color: isDark ? '#94A3B8' : 'var(--text-muted)' }}>
                    {(isLoading || isMonthlyLoading) ? 'Aggregating PCFs, Sheets, InchDia and Users...' : 'No records match the selected filters.'}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* 3. Legend directly below Chart + Data Table */}
        {(chartView === 'fmr_vs_spoolgen' || chartView === 'plan_vs_actual') ? (
          fmrVsSpoolgenProcessedData.data.length > 0 && (
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '24px',
              flexWrap: 'wrap',
              paddingTop: '6px'
            }}>
              {/* Field Markup Received Bar */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12.5px', fontWeight: 700, color: isDark ? '#E2E8F0' : '#1E293B' }}>
                <span style={{ display: 'inline-block', width: '12px', height: '12px', borderRadius: '2px', background: '#F97316' }} />
                <span>Field Markup Received</span>
              </div>
              {/* Spoolgen Completed Bar */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12.5px', fontWeight: 700, color: isDark ? '#E2E8F0' : '#1E293B' }}>
                <span style={{ display: 'inline-block', width: '12px', height: '12px', borderRadius: '2px', background: '#0284C7' }} />
                <span>Spoolgen Completed</span>
              </div>
              {/* Field Markup Received Cumulative */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12.5px', fontWeight: 700, color: isDark ? '#E2E8F0' : '#1E293B' }}>
                <div style={{ display: 'flex', alignItems: 'center', position: 'relative', width: '18px', height: '12px' }}>
                  <span style={{ position: 'absolute', top: '5px', left: 0, width: '18px', height: '2px', background: '#F97316' }} />
                  <span style={{ position: 'absolute', top: '2.5px', left: '5px', width: '7px', height: '7px', borderRadius: '50%', background: '#F97316', border: '1.5px solid #FFFFFF' }} />
                </div>
                <span>Field Markup Received (Cumulative)</span>
              </div>
              {/* Spoolgen Completed Cumulative */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12.5px', fontWeight: 700, color: isDark ? '#E2E8F0' : '#1E293B' }}>
                <div style={{ display: 'flex', alignItems: 'center', position: 'relative', width: '18px', height: '12px' }}>
                  <span style={{ position: 'absolute', top: '5px', left: 0, width: '18px', height: '2px', background: '#2563EB' }} />
                  <span style={{ position: 'absolute', top: '2.5px', left: '5px', width: '7px', height: '7px', borderRadius: '50%', background: '#2563EB', border: '1.5px solid #FFFFFF' }} />
                </div>
                <span>Spoolgen Completed (Cumulative)</span>
              </div>
            </div>
          )
        ) : (
          activeSummaryData.length > 0 && (
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '24px',
              flexWrap: 'wrap',
              paddingTop: '6px'
            }}>
              {(monthlyLocalMetric === 'all' || monthlyLocalMetric === 'pcfs') && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12.5px', fontWeight: 700, color: isDark ? '#E2E8F0' : 'var(--text-primary)' }}>
                  <span style={{ display: 'inline-block', width: '11px', height: '11px', borderRadius: '2.5px', background: '#9333EA' }} />
                  <span>No. of PCFs</span>
                </div>
              )}
              {(monthlyLocalMetric === 'all' || monthlyLocalMetric === 'sheets') && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12.5px', fontWeight: 700, color: isDark ? '#E2E8F0' : 'var(--text-primary)' }}>
                  <span style={{ display: 'inline-block', width: '11px', height: '11px', borderRadius: '2.5px', background: '#3B82F6' }} />
                  <span>No. of ISO Sheets</span>
                </div>
              )}
              {(monthlyLocalMetric === 'all' || monthlyLocalMetric === 'inch_dia') && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12.5px', fontWeight: 700, color: isDark ? '#E2E8F0' : 'var(--text-primary)' }}>
                  <span style={{ display: 'inline-block', width: '11px', height: '11px', borderRadius: '2.5px', background: '#EF5350' }} />
                  <span>Sum of InchDia</span>
                </div>
              )}
              {(monthlyLocalMetric === 'all' || monthlyLocalMetric === 'users') && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12.5px', fontWeight: 700, color: isDark ? '#E2E8F0' : 'var(--text-primary)' }}>
                  <span style={{ display: 'inline-block', width: '11px', height: '11px', borderRadius: '2.5px', background: '#57B76A' }} />
                  <span>No. of Users</span>
                </div>
              )}
            </div>
          )
        )}
      </div>

{/* =========================================================================
          4. USER PRODUCTIVITY TABLE
          Columns: Project | Allocated | No Of PCFs | No Of ISO Sheets | InchDia
          Bottom Row: TOTAL
          ========================================================================= */}
      <div style={{
        background: 'var(--bg-card)',
        borderRadius: '16px',
        border: '1px solid var(--border-color)',
        padding: '24px',
        boxShadow: 'var(--shadow-sm)'
      }}>
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px',
          marginBottom: '18px'
        }}>
          <div>
            <h3 style={{
              fontSize: '17px',
              fontWeight: 800,
              color: 'var(--text-primary)',
              margin: '0 0 4px 0',
              display: 'flex',
              alignItems: 'center',
              gap: '8px'
            }}>
              <Users size={18} style={{ color: 'var(--primary-blue)' }} />
              User Productivity Table
            </h3>
            {/* <p style={{ fontSize: '12.5px', color: 'var(--text-muted)', margin: 0 }}>
              Mode: <strong>{dateType === 'weekly' ? 'Weekly' : 'Monthly'}</strong>
              {selectedMonth !== 'ALL' ? ` • Month: ${data?.available_months?.find(m => m.id === selectedMonth)?.label || selectedMonth}` : ' • All Months'}
              {dateType === 'weekly' && selectedWeek !== 'ALL' ? ` • ${selectedWeek}` : ''}
              {selectedUser !== 'ALL' ? ` • Allocated: ${selectedUser}` : ' • All Users'}
            </p> */}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              background: 'var(--bg-input, #F8FAFC)',
              border: '1px solid var(--border-color)',
              borderRadius: '10px',
              padding: '7px 12px',
              minWidth: '210px'
            }}>
              <Search size={14} style={{ color: 'var(--text-muted)' }} />
              <input
                type="text"
                placeholder={`Search ${tableUserHeader}...`}
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  notifySettingsChange({ search_term: e.target.value });
                }}
                style={{
                  border: 'none',
                  background: 'transparent',
                  outline: 'none',
                  fontSize: '12.5px',
                  color: 'var(--text-primary)',
                  width: '100%'
                }}
              />
            </div>
          </div>
        </div>

        {/* Excel-style Corporate Table / Clean Empty State */}
        {tableRows.length > 0 ? (
          <div style={{
            overflowX: 'auto',
            borderRadius: '12px',
            border: '1px solid var(--border-color)'
          }}>
            <table style={{
              width: '100%',
              borderCollapse: 'collapse',
              fontSize: '13.5px',
              textAlign: 'left'
            }}>
              <thead>
                <tr style={{
                  background: 'linear-gradient(180deg, rgba(37, 99, 235, 0.12) 0%, rgba(37, 99, 235, 0.05) 100%)',
                  borderBottom: '2px solid var(--border-color)',
                  color: 'var(--text-primary)'
                }}>
                  <th style={{ padding: '14px 18px', fontWeight: 800, borderRight: '1px solid var(--border-color)' }}>Project</th>
                  <th style={{ padding: '14px 18px', fontWeight: 800, borderRight: '1px solid var(--border-color)' }}>{tableUserHeader}</th>
                  <th style={{ padding: '14px 18px', fontWeight: 800, textAlign: 'right', borderRight: '1px solid var(--border-color)' }}>No Of PCFs</th>
                  <th style={{ padding: '14px 18px', fontWeight: 800, textAlign: 'right', borderRight: '1px solid var(--border-color)' }}>No Of ISO Sheets</th>
                  <th style={{ padding: '14px 18px', fontWeight: 800, textAlign: 'right' }}>InchDia</th>
                </tr>
              </thead>
              <tbody>
                {tableRows.map((row, idx) => (
                  <tr
                    key={`${row.project}-${row.allocated || row.user_name}-${idx}`}
                    style={{
                      borderBottom: '1px solid var(--border-color)',
                      background: idx % 2 === 0 ? 'transparent' : 'rgba(148, 163, 184, 0.04)',
                      transition: 'background 0.15s ease'
                    }}
                    onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(37, 99, 235, 0.06)'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = idx % 2 === 0 ? 'transparent' : 'rgba(148, 163, 184, 0.04)'; }}
                  >
                    <td style={{ padding: '12px 18px', fontWeight: 700, color: 'var(--text-primary)', borderRight: '1px solid var(--border-color)' }}>
                      {formatCell(row.project)}
                    </td>
                    <td style={{ padding: '12px 18px', fontWeight: 700, color: 'var(--primary-blue, #2563EB)', borderRight: '1px solid var(--border-color)' }}>
                      {formatCell(row.allocated || row.allocated_user || row.user_name)}
                    </td>
                    <td style={{ padding: '12px 18px', textAlign: 'right', fontWeight: 600, color: 'var(--text-primary)', borderRight: '1px solid var(--border-color)' }}>
                      {formatNumber(row.pcfs, 0)}
                    </td>
                    <td style={{ padding: '12px 18px', textAlign: 'right', fontWeight: 600, color: 'var(--text-primary)', borderRight: '1px solid var(--border-color)' }}>
                      {formatNumber(row.iso_sheets, 0)}
                    </td>
                    <td style={{ padding: '12px 18px', textAlign: 'right', fontWeight: 700, color: '#10B981' }}>
                      {formatNumber(row.inch_dia, 2)}
                    </td>
                  </tr>
                ))}
              </tbody>

              {/* TOTAL ROW (FINAL TABLE FOOTER - NO ROW BELOW TOTAL) */}
              <tfoot>
                <tr style={{
                  background: 'rgba(37, 99, 235, 0.1)',
                  borderTop: '2px solid var(--primary-blue, #2563EB)',
                  borderBottom: '1px solid var(--border-color)',
                  color: 'var(--text-primary)'
                }}>
                  <td style={{ padding: '13px 18px', fontWeight: 900, letterSpacing: '0.5px', borderRight: '1px solid var(--border-color)' }}>
                    TOTAL
                  </td>
                  <td style={{ padding: '13px 18px', fontWeight: 700, color: 'var(--text-muted)', borderRight: '1px solid var(--border-color)' }}>
                    {computedSummary.userCount > 0 ? (activity === 'issued' ? 'Total Scope' : `${computedSummary.userCount} Users`) : ''}
                  </td>
                  <td style={{ padding: '13px 18px', textAlign: 'right', fontWeight: 900, borderRight: '1px solid var(--border-color)' }}>
                    {formatNumber(computedSummary.totals.pcfs, 0)}
                  </td>
                  <td style={{ padding: '13px 18px', textAlign: 'right', fontWeight: 900, borderRight: '1px solid var(--border-color)' }}>
                    {formatNumber(computedSummary.totals.iso_sheets, 0)}
                  </td>
                  <td style={{ padding: '13px 18px', textAlign: 'right', fontWeight: 900, color: '#10B981', fontSize: '14px' }}>
                    {formatNumber(computedSummary.totals.inch_dia, 2)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        ) : (
          <div style={{
            padding: '52px 24px',
            textAlign: 'center',
            background: 'var(--bg-input, #F8FAFC)',
            borderRadius: '12px',
            border: '1px dashed var(--border-color)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '12px'
          }}>
            {isLoading ? (
              <Loader2 size={38} className="spin" style={{ color: 'var(--primary-blue)' }} />
            ) : (
              <Database size={38} style={{ color: 'var(--text-muted)', opacity: 0.6 }} />
            )}
            <div style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text-primary)' }}>
              {isLoading
                ? 'Loading User Productivity Data...'
                : (isSingleDate
                    ? `No Productivity Data Available for ${singleDateDisplay || 'selected date'}`
                    : 'No Productivity Data Available')}
            </div>
            <div style={{ fontSize: '12.5px', color: 'var(--text-muted)', maxWidth: '420px' }}>
              {isLoading
                ? 'Fetching and calculating Excel Main sheet metrics...'
                : 'No records match the selected filters. Try adjusting the Activity, Date Range, or User.'}
            </div>
          </div>
        )}
      </div>

      {localToast && (
        <Toast toast={localToast} onClose={() => setLocalToast(null)} />
      )}


    </div>
  );
}
