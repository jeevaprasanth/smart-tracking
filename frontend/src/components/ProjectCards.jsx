import React from 'react';
import { Layers, Gauge, Database, FileText, ArrowRight, FolderArchive, Layers2 } from 'lucide-react';

export default function ProjectCards({ projects, onSelectProject }) {
  if (!projects || projects.length === 0) {
    return null;
  }

  return (
    <div style={{ marginBottom: '32px' }} className="fade-in">
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: '16px'
      }}>
        <div>
          <h3 style={{ fontSize: '18px', fontWeight: 700, color: 'var(--text-primary)', margin: 0 }}>
            Available Projects ({projects.length})
          </h3>
          <p style={{ fontSize: '13px', color: 'var(--text-muted)', margin: '2px 0 0 0' }}>
            Discovered from 'Unit-1' in the 'Main' sheet across selected Excel files. Click a project to view its Scope &amp; Progress Dashboard.
          </p>
        </div>
      </div>

      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
        gap: '20px'
      }}>
        {projects.map((proj, idx) => (
          <div
            key={idx}
            onClick={() => onSelectProject(proj.project_name)}
            style={{
              background: 'var(--bg-card)',
              border: '1.5px solid var(--border-color)',
              borderRadius: '16px',
              padding: '24px',
              boxShadow: 'var(--shadow-card)',
              cursor: 'pointer',
              position: 'relative',
              overflow: 'hidden',
              transition: 'all 0.2s ease-in-out',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between'
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.borderColor = 'var(--primary-blue)';
              e.currentTarget.style.transform = 'translateY(-2px)';
              e.currentTarget.style.boxShadow = 'var(--shadow-lg)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.borderColor = 'var(--border-color)';
              e.currentTarget.style.transform = 'translateY(0)';
              e.currentTarget.style.boxShadow = 'var(--shadow-card)';
            }}
          >
            {/* Top color accent strip */}
            <div style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              height: '4px',
              background: idx % 3 === 0
                ? 'var(--gradient-primary)'
                : idx % 3 === 1
                  ? 'var(--gradient-accent)'
                  : 'linear-gradient(135deg, #10B981 0%, #06B6D4 100%)'
            }} />

            <div>
              {/* Project Title & Badge */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <div style={{
                    background: 'var(--bg-active)',
                    color: 'var(--primary-blue)',
                    padding: '8px',
                    borderRadius: '10px'
                  }}>
                    <Layers size={20} />
                  </div>
                  <div>
                    <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                      Unit-1
                    </span>
                    <h4 style={{ fontSize: '20px', fontWeight: 800, color: 'var(--text-primary)', margin: 0, letterSpacing: '-0.3px' }}>
                      {proj.project_name}
                    </h4>
                  </div>
                </div>

                <span style={{
                  background: 'var(--bg-input)',
                  border: '1px solid var(--border-color)',
                  color: 'var(--text-secondary)',
                  padding: '4px 10px',
                  borderRadius: '12px',
                  fontSize: '11px',
                  fontWeight: 600
                }}>
                  Project #{idx + 1}
                </span>
              </div>

              {/* Total Scope Box */}
              <div style={{
                background: 'var(--bg-input)',
                borderRadius: '12px',
                padding: '16px',
                border: '1px solid var(--border-color)',
                marginBottom: '16px'
              }}>
                <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase', marginBottom: '8px' }}>
                  Total Project Scope
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '11px', color: 'var(--text-muted)', marginBottom: '2px' }}>
                      <Gauge size={12} style={{ color: 'var(--primary-blue)' }} />
                      <span>Total InchDia</span>
                    </div>
                    <div style={{ fontSize: '20px', fontWeight: 800, color: 'var(--primary-blue)', fontFamily: 'var(--font-mono)' }}>
                      {Math.round(proj.total_scope_inchdia || 0).toLocaleString('en-IN')}
                    </div>
                  </div>

                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '11px', color: 'var(--text-muted)', marginBottom: '2px' }}>
                      <Layers2 size={12} style={{ color: '#0891b2' }} />
                      <span>ISO Engg Sheets</span>
                    </div>
                    <div style={{ fontSize: '20px', fontWeight: 800, color: 'var(--text-primary)', fontFamily: 'var(--font-mono)' }}>
                      {Math.round(proj.total_scope_iso_count || 0).toLocaleString('en-IN')}
                    </div>
                  </div>
                </div>

                <div style={{ marginTop: '10px', paddingTop: '8px', borderTop: '1px dashed var(--border-color)', display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: 'var(--text-muted)' }}>
                  <span>Total Records: <strong>{Math.round(proj.total_records || 0).toLocaleString('en-IN')}</strong></span>
                  <span>Unique Files: <strong>{Math.round(proj.unique_file_names || 0).toLocaleString('en-IN')}</strong></span>
                </div>
              </div>

              {/* Source Files */}
              {proj.source_files && proj.source_files.length > 0 && (
                <div style={{ marginBottom: '16px' }}>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <FolderArchive size={11} />
                    <span>Source Files ({proj.source_files.length}):</span>
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                    {proj.source_files.map((sf, sIdx) => (
                      <span
                        key={sIdx}
                        style={{
                          background: 'var(--bg-active)',
                          color: 'var(--text-secondary)',
                          padding: '2px 8px',
                          borderRadius: '6px',
                          fontSize: '11px',
                          fontFamily: 'var(--font-mono)'
                        }}
                      >
                        {sf}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Bottom Action */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingTop: '14px',
              borderTop: '1px solid var(--border-color)',
              color: 'var(--primary-blue)',
              fontSize: '13px',
              fontWeight: 700
            }}>
              <span>Open Scope Dashboard</span>
              <ArrowRight size={16} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
