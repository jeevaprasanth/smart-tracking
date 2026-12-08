import React from 'react';
import { Table, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, ArrowUpDown, Loader2 } from 'lucide-react';

export function formatCell(val) {
  if (val === undefined || val === null) return '-';
  const s = String(val).trim();
  if (!s || ['none', 'null', 'undefined', 'nan', '-', '--', '---', 'n/a', '(blank)'].includes(s.toLowerCase())) {
    return '-';
  }
  return s;
}

export function formatInchDia(val) {
  if (val === undefined || val === null) return '-';
  const s = String(val).trim().toLowerCase();
  if (!s || ['none', 'null', 'undefined', 'nan', '-', '--', '---', 'n/a', '(blank)'].includes(s)) return '-';
  const num = Number(val);
  if (isNaN(num)) return '-';
  return num.toFixed(2);
}

export default function DataTable({
  rows,
  pagination,
  onPageChange,
  sortBy,
  sortOrder,
  onSort,
  isLoading
}) {
  const { page = 1, total_pages = 1, total_records = 0, page_size = 200 } = pagination || {};
  const startRow = total_records > 0 ? (page - 1) * page_size + 1 : 0;
  const endRow = Math.min(page * page_size, total_records);

  const columns = [
    { key: 'unit_1', label: 'Unit-1', align: 'left', minWidth: '110px' },
    { key: 'ag_ug', label: 'AG/UG', align: 'left', minWidth: '90px' },
    { key: 'file_name', label: 'File name', align: 'left', minWidth: '170px' },
    { key: 'sheet_no', label: 'Sheet No', align: 'left', minWidth: '90px' },
    { key: 'inch_dia', label: 'InchDia', align: 'right', minWidth: '110px', isNumeric: true },
    { key: 'revision_status', label: 'Revision Status', align: 'left', minWidth: '130px' },
    { key: 'field_markup', label: 'Field Markup', align: 'left', minWidth: '130px' },
    { key: 'spoolgen_status', label: 'Spoolgen Status', align: 'left', minWidth: '140px' },
    { key: 'allocated', label: 'Allocated', align: 'left', minWidth: '130px' },
    { key: 'spoolgen_date', label: 'Spoolgen Date', align: 'left', minWidth: '120px' },
    { key: 'checked_by', label: 'Checked By', align: 'left', minWidth: '120px' },
    { key: 'checking_by', label: 'Checking By', align: 'left', minWidth: '120px' },
    { key: 'checking_status', label: 'Checking Status', align: 'left', minWidth: '140px' },
    { key: 'checked_date', label: 'Checked Date', align: 'left', minWidth: '120px' },
    { key: 'ealps_done_by', label: 'EALPS Done By', align: 'left', minWidth: '130px' },
    { key: 'ealps_status', label: 'eALPS Status', align: 'left', minWidth: '130px' },
    { key: 'ealps_upld_date', label: 'EALPS Upld Date', align: 'left', minWidth: '130px' }
  ];

  if (!rows || rows.length === 0) {
    return (
      <div style={{
        background: 'var(--bg-card)',
        border: '1px solid var(--border-color)',
        borderRadius: '16px',
        padding: '40px',
        textAlign: 'center',
        color: 'var(--text-muted)',
        boxShadow: 'var(--shadow-card)'
      }}>
        <Table size={32} style={{ margin: '0 auto 12px', opacity: 0.4 }} />
        <h4 style={{ fontSize: '15px', color: 'var(--text-secondary)', marginBottom: '4px' }}>
          No records match the selected filters
        </h4>
        <p style={{ fontSize: '13px' }}>
          Try adjusting your Revision Type or other dimension filters.
        </p>
      </div>
    );
  }

  return (
    <div style={{
      background: 'var(--bg-card)',
      border: '1px solid var(--border-color)',
      borderRadius: '16px',
      padding: '24px',
      boxShadow: 'var(--shadow-card)',
      position: 'relative'
    }}>
      {/* Table Header & Pagination Summary */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: '18px',
        flexWrap: 'wrap',
        gap: '12px'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div style={{
            background: 'var(--bg-active)',
            color: 'var(--primary-blue)',
            padding: '8px',
            borderRadius: '10px'
          }}>
            <Table size={20} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <h3 style={{ fontSize: '16px', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
                Main Dataset Records Preview
              </h3>
              <span style={{
                background: 'var(--bg-input)',
                border: '1px solid var(--border-color)',
                color: 'var(--text-muted)',
                borderRadius: '6px',
                padding: '2px 8px',
                fontSize: '11px',
                fontFamily: 'var(--font-mono)'
              }}>
                200 rows/page
              </span>
            </div>
            <p style={{ fontSize: '12px', color: 'var(--text-muted)', margin: 0 }}>
              Showing rows <strong>{startRow.toLocaleString()} - {endRow.toLocaleString()}</strong> of <strong>{total_records.toLocaleString()}</strong> matching records (Page {page} of {total_pages})
            </p>
          </div>
        </div>

        {/* Server-Side Pagination Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <button
            type="button"
            onClick={() => onPageChange(1)}
            disabled={page <= 1 || isLoading}
            style={{
              background: 'var(--bg-input)',
              color: 'var(--text-secondary)',
              border: '1px solid var(--border-color)',
              borderRadius: '8px',
              padding: '6px 8px',
              display: 'flex',
              alignItems: 'center'
            }}
            title="First Page"
          >
            <ChevronsLeft size={16} />
          </button>

          <button
            type="button"
            onClick={() => onPageChange(page - 1)}
            disabled={page <= 1 || isLoading}
            style={{
              background: 'var(--bg-input)',
              color: 'var(--text-secondary)',
              border: '1px solid var(--border-color)',
              borderRadius: '8px',
              padding: '6px 10px',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '12px',
              fontWeight: 500
            }}
          >
            <ChevronLeft size={15} />
            <span>Previous</span>
          </button>

          <div style={{
            padding: '6px 12px',
            background: 'var(--bg-active)',
            border: '1px solid rgba(67, 85, 219, 0.2)',
            borderRadius: '8px',
            fontSize: '12px',
            fontFamily: 'var(--font-mono)',
            fontWeight: 600,
            color: 'var(--primary-blue)'
          }}>
            {page} / {total_pages}
          </div>

          <button
            type="button"
            onClick={() => onPageChange(page + 1)}
            disabled={page >= total_pages || isLoading}
            style={{
              background: 'var(--bg-input)',
              color: 'var(--text-secondary)',
              border: '1px solid var(--border-color)',
              borderRadius: '8px',
              padding: '6px 10px',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              fontSize: '12px',
              fontWeight: 500
            }}
          >
            <span>Next</span>
            <ChevronRight size={15} />
          </button>

          <button
            type="button"
            onClick={() => onPageChange(total_pages)}
            disabled={page >= total_pages || isLoading}
            style={{
              background: 'var(--bg-input)',
              color: 'var(--text-secondary)',
              border: '1px solid var(--border-color)',
              borderRadius: '8px',
              padding: '6px 8px',
              display: 'flex',
              alignItems: 'center'
            }}
            title="Last Page"
          >
            <ChevronsRight size={16} />
          </button>
        </div>
      </div>

      {/* Table Container */}
      <div style={{
        position: 'relative',
        maxHeight: '520px',
        overflowX: 'auto',
        overflowY: 'auto',
        border: '1px solid var(--border-color)',
        borderRadius: '12px',
        background: 'var(--bg-card)'
      }}>
        {isLoading && (
          <div style={{
            position: 'absolute',
            inset: 0,
            background: 'rgba(255, 255, 255, 0.75)',
            backdropFilter: 'blur(2px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 30,
            gap: '8px',
            color: 'var(--primary-blue)'
          }}>
            <Loader2 size={24} style={{ animation: 'spin 1s linear infinite' }} />
            <span style={{ fontSize: '13px', fontWeight: 600 }}>Loading records...</span>
          </div>
        )}

        <table style={{
          width: '100%',
          borderCollapse: 'collapse',
          fontSize: '12px',
          textAlign: 'left',
          minWidth: '1800px'
        }}>
          <thead style={{
            position: 'sticky',
            top: 0,
            zIndex: 20,
            background: 'var(--bg-input)',
            borderBottom: '2px solid var(--border-color)'
          }}>
            <tr>
              <th style={{
                padding: '12px 14px',
                color: 'var(--text-muted)',
                fontWeight: 600,
                fontSize: '11px',
                textTransform: 'uppercase',
                width: '60px',
                position: 'sticky',
                left: 0,
                background: 'var(--bg-input)',
                zIndex: 21
              }}>
                #
              </th>

              {columns.map(col => (
                <th
                  key={col.key}
                  onClick={() => onSort(col.key)}
                  style={{
                    padding: '12px 14px',
                    color: col.isNumeric ? 'var(--primary-blue)' : 'var(--text-primary)',
                    fontWeight: 600,
                    fontSize: '11px',
                    textTransform: 'uppercase',
                    letterSpacing: '0.3px',
                    cursor: 'pointer',
                    userSelect: 'none',
                    whiteSpace: 'nowrap',
                    minWidth: col.minWidth,
                    textAlign: col.align
                  }}
                >
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: col.align === 'right' ? 'flex-end' : 'flex-start',
                    gap: '5px'
                  }}>
                    <span>{col.label}</span>
                    <ArrowUpDown
                      size={11}
                      style={{ color: sortBy === col.key ? 'var(--primary-blue)' : 'var(--text-muted)' }}
                    />
                  </div>
                </th>
              ))}
            </tr>
          </thead>

          <tbody>
            {rows.map((row, rIdx) => {
              const rowNum = startRow + rIdx;
              const formattedRev = formatCell(row.revision_status);
              const revColor = formattedRev.toLowerCase().includes('fresh')
                ? { bg: 'rgba(16, 185, 129, 0.1)', text: '#059669' }
                : formattedRev.toLowerCase().includes('rev')
                  ? { bg: 'rgba(59, 130, 246, 0.1)', text: '#2563EB' }
                  : { bg: 'rgba(244, 63, 94, 0.1)', text: '#E11D48' };

              const formattedAgUg = formatCell(row.ag_ug);
              const formattedFm = formatCell(row.field_markup);

              return (
                <tr
                  key={rIdx}
                  style={{
                    borderBottom: '1px solid var(--border-color)',
                    background: rIdx % 2 === 0 ? 'transparent' : 'var(--bg-hover)',
                    transition: 'background 0.12s ease'
                  }}
                >
                  <td style={{
                    padding: '9px 14px',
                    color: 'var(--text-muted)',
                    fontFamily: 'var(--font-mono)',
                    fontSize: '11px',
                    position: 'sticky',
                    left: 0,
                    background: rIdx % 2 === 0 ? 'var(--bg-card)' : 'var(--bg-hover)',
                    zIndex: 10
                  }}>
                    {rowNum}
                  </td>

                  <td style={{ padding: '9px 14px', fontWeight: 600, color: 'var(--text-primary)', whiteSpace: 'nowrap' }}>
                    {formatCell(row.unit_1)}
                  </td>

                  <td style={{ padding: '9px 14px', whiteSpace: 'nowrap' }}>
                    {formattedAgUg !== '-' ? (
                      <span style={{
                        background: formattedAgUg === 'AG' ? 'rgba(59, 130, 246, 0.1)' : formattedAgUg === 'UG' ? 'rgba(16, 185, 129, 0.1)' : 'rgba(100, 116, 139, 0.1)',
                        color: formattedAgUg === 'AG' ? '#2563EB' : formattedAgUg === 'UG' ? '#059669' : '#64748B',
                        padding: '2px 8px',
                        borderRadius: '6px',
                        fontSize: '11px',
                        fontWeight: 700
                      }}>
                        {formattedAgUg}
                      </span>
                    ) : (
                      <span style={{ color: 'var(--text-muted)' }}>-</span>
                    )}
                  </td>

                  <td style={{ padding: '9px 14px', color: 'var(--text-primary)', whiteSpace: 'nowrap' }}>
                    {formatCell(row.file_name)}
                  </td>

                  <td style={{ padding: '9px 14px', color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)', whiteSpace: 'nowrap' }}>
                    {formatCell(row.sheet_no)}
                  </td>

                  <td style={{
                    padding: '9px 14px',
                    color: 'var(--primary-blue)',
                    fontFamily: 'var(--font-mono)',
                    fontWeight: 700,
                    textAlign: 'right',
                    whiteSpace: 'nowrap'
                  }}>
                    {formatInchDia(row.inch_dia)}
                  </td>

                  <td style={{ padding: '9px 14px', whiteSpace: 'nowrap' }}>
                    {formattedRev !== '-' ? (
                      <span style={{
                        background: revColor.bg,
                        color: revColor.text,
                        padding: '2px 8px',
                        borderRadius: '6px',
                        fontSize: '11px',
                        fontWeight: 600
                      }}>
                        {formattedRev}
                      </span>
                    ) : (
                      <span style={{ color: 'var(--text-muted)' }}>-</span>
                    )}
                  </td>

                  <td style={{ padding: '9px 14px', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                    {formattedFm !== '-' ? (
                      <span style={{
                        background: 'rgba(34, 211, 238, 0.08)',
                        color: '#0891b2',
                        padding: '2px 6px',
                        borderRadius: '4px',
                        fontSize: '11px',
                        fontWeight: 500
                      }}>
                        {formattedFm}
                      </span>
                    ) : '-'}
                  </td>

                  <td style={{ padding: '9px 14px', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                    {formatCell(row.spoolgen_status)}
                  </td>

                  <td style={{ padding: '9px 14px', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                    {formatCell(row.allocated)}
                  </td>

                  <td style={{ padding: '9px 14px', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', fontSize: '11px', whiteSpace: 'nowrap' }}>
                    {formatCell(row.spoolgen_date)}
                  </td>

                  <td style={{ padding: '9px 14px', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                    {formatCell(row.checked_by)}
                  </td>

                  <td style={{ padding: '9px 14px', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                    {formatCell(row.checking_by)}
                  </td>

                  <td style={{ padding: '9px 14px', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                    {formatCell(row.checking_status)}
                  </td>

                  <td style={{ padding: '9px 14px', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', fontSize: '11px', whiteSpace: 'nowrap' }}>
                    {formatCell(row.checked_date)}
                  </td>

                  <td style={{ padding: '9px 14px', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                    {formatCell(row.ealps_done_by)}
                  </td>

                  <td style={{ padding: '9px 14px', color: 'var(--text-secondary)', whiteSpace: 'nowrap' }}>
                    {formatCell(row.ealps_status)}
                  </td>

                  <td style={{ padding: '9px 14px', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', fontSize: '11px', whiteSpace: 'nowrap' }}>
                    {formatCell(row.ealps_upld_date)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
