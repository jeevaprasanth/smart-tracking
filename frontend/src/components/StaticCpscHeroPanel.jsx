import React from 'react';
import { Layers, Database, RefreshCw, Cpu, Activity, CheckCircle2 } from 'lucide-react';

/**
 * Static CPSC Background Branding Area
 * 
 * Sits directly on the deep teal background of Create Dashboard and Monitoring Center.
 * CRITICAL REQUIREMENTS:
 * - NO separate card
 * - NO bordered container
 * - NO rounded card
 * - NO floating panel
 * - NO glass card
 * - NO shadow box around CPSC
 * 
 * The typography and branding are printed directly on the page background canvas.
 * Permanently static: never scrolls horizontally when project cards are scrolled.
 */








export default function StaticCpscHeroPanel({ style = {}, children = null }) {
  return (
    <div className="cpsc-static-brand-area" style={style}>
      {/* Top Branding Section */}
      <div style={{ position: 'relative', zIndex: 1 }}>
        {/* Project Analytics Category Pill - Minimal translucent outline directly on background */}
        {/* <div style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '8px',
          background: 'rgba(255, 255, 255, 0.08)',
          border: '1px solid rgba(6, 182, 212, 0.35)',
          padding: '6px 14px',
          borderRadius: '30px',
          marginBottom: '20px'
        }}>
          <div style={{
            width: '20px',
            height: '20px',
            borderRadius: '6px',
            background: 'linear-gradient(135deg, #2563EB 0%, #06B6D4 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 2px 8px rgba(6, 182, 212, 0.35)'
          }}>
            <Layers size={12} color="#FFFFFF" />
          </div>
          <span style={{
            fontSize: '11px',
            fontWeight: 800,
            letterSpacing: '1.2px',
            textTransform: 'uppercase',
            color: '#38BDF8'
          }}>
            PROJECT ANALYTICS
          </span>
        </div> */}

        {/* CPSC Monogram Mark & Main Title */}
        <div style={{ marginBottom: children ? '28px' : '14px' }}>
          <h1 style={{
            fontSize: '73px',
            fontWeight: 900,
            letterSpacing: '-1.5px',
            lineHeight: 0.95,
            margin: '0 0 14px 0',
            color: '#FFFFFF',
            textShadow: '0 2px 18px rgba(0, 0, 0, 0.28)',
            fontFamily: "'Black Ops One', sans-serif",
            fontStyle: 'normal'
          }}>
            CPSC
          </h1>
          <h2 style={{
            fontSize: '34px',
            fontWeight: 500,
            letterSpacing: '0.8px',
            lineHeight: 1.18,
            margin: 0,
            color: '#F0F9FF',
            textTransform: 'uppercase',
            textShadow: '0 1px 8px rgba(0, 0, 0, 0.2)',
            fontFamily: "'Black Ops One', sans-serif",
            fontStyle: 'normal'
          }}>
            CENTRAL PIPING<br />SUPPORT CENTER
          </h2>
        </div>

        {/* Optional Sub-content (e.g. Live Monitoring Summary in Monitoring Center) */}
        {children}
      </div>
    </div>
  );
}
