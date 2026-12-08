import React, { useState, useEffect, useRef } from 'react';
import { User, BadgeCheck, ArrowRight, Sparkles, ShieldCheck } from 'lucide-react';

/**
 * WelcomePopup - Startup gate modal for Smart Tracking CPSC Admin Portal.
 * 
 * Requirements:
 * 1. Clean, premium Welcome popup before showing main application.
 * 2. Mandatory "Enter Your Name" and "Enter Your PS No." inputs.
 * 3. Cannot continue if either field is empty.
 * 4. On Continue: invokes onContinue({ name, psNo }) and opens Create Dashboard.
 * 5. Blue / Cyan premium CPSC Admin Portal UI theme.
 */
export default function WelcomePopup({ isOpen, onContinue, initialName = '', initialPsNo = '' }) {
  const [name, setName] = useState(initialName);
  const [psNo, setPsNo] = useState(initialPsNo);
  const [errorMessage, setErrorMessage] = useState('');
  const [touched, setTouched] = useState({ name: false, psNo: false });
  const [shouldRender, setShouldRender] = useState(Boolean(isOpen));
  const [isClosing, setIsClosing] = useState(false);
  const nameInputRef = useRef(null);
  const closeTimerRef = useRef(null);

  useEffect(() => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (isOpen) {
      setShouldRender(true);
      setIsClosing(false);
      setName(initialName);
      setPsNo(initialPsNo);
      setErrorMessage('');
      setTouched({ name: false, psNo: false });
      // Auto-focus the name field
      const timer = setTimeout(() => {
        nameInputRef.current?.focus();
      }, 100);
      return () => clearTimeout(timer);
    } else if (shouldRender) {
      setIsClosing(true);
      closeTimerRef.current = setTimeout(() => {
        setShouldRender(false);
        setIsClosing(false);
        closeTimerRef.current = null;
      }, 215);
    }
  }, [isOpen, initialName, initialPsNo]);

  if (!shouldRender) return null;

  const isNameEmpty = !name.trim();
  const isPsNoEmpty = !psNo.trim();
  const isFormValid = !isNameEmpty && !isPsNoEmpty;

  const handleSubmit = (e) => {
    e.preventDefault();
    setTouched({ name: true, psNo: true });

    if (isNameEmpty && isPsNoEmpty) {
      setErrorMessage('Please enter both your Name and PS No. to continue.');
      nameInputRef.current?.focus();
      return;
    }
    if (isNameEmpty) {
      setErrorMessage('Name is mandatory. Please enter your name.');
      nameInputRef.current?.focus();
      return;
    }
    if (isPsNoEmpty) {
      setErrorMessage('PS No. is mandatory. Please enter your PS number.');
      return;
    }

    setErrorMessage('');
    onContinue({
      name: name.trim(),
      psNo: psNo.trim()
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="welcome-modal-title"
      aria-describedby="welcome-modal-desc"
      className={isClosing ? 'backdrop-fade-out' : 'backdrop-fade-in'}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 99999,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px',
        boxSizing: 'border-box',
        background: 'rgba(10, 20, 38, 0.82)',
        backdropFilter: 'blur(16px)',
        WebkitBackdropFilter: 'blur(16px)',
        pointerEvents: isClosing ? 'none' : 'auto'
      }}
    >
      {/* Ambient background glows */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          width: '520px',
          height: '520px',
          borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(6, 182, 212, 0.18) 0%, rgba(2, 132, 199, 0.08) 50%, transparent 70%)',
          pointerEvents: 'none',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          zIndex: 0
        }}
      />

      {/* Modal Card */}
      <div
        style={{
          position: 'relative',
          zIndex: 1,
          width: '100%',
          maxWidth: '460px',
          background: 'linear-gradient(145deg, #0C192E 0%, #0F233F 100%)',
          border: '1.5px solid rgba(6, 182, 212, 0.35)',
          borderRadius: '24px',
          boxShadow: '0 25px 65px rgba(0, 0, 0, 0.65), 0 0 35px rgba(6, 182, 212, 0.16)',
          padding: '36px 32px 32px 32px',
          boxSizing: 'border-box',
          color: '#FFFFFF',
          animation: 'cpscScaleIn 0.25s ease-out'
        }}
      >
        {/* Subtle Top Cyan Accent Bar */}
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            top: 0,
            left: '15%',
            right: '15%',
            height: '3px',
            background: 'linear-gradient(90deg, transparent 0%, #06B6D4 50%, transparent 100%)',
            borderRadius: '0 0 4px 4px'
          }}
        />

        {/* Header Section */}
        <div style={{ textAlign: 'center', marginBottom: '28px' }}>
          {/* Icon Badge */}
          <div
            style={{
              width: '62px',
              height: '62px',
              margin: '0 auto 16px',
              borderRadius: '18px',
              background: 'linear-gradient(135deg, #0284C7 0%, #06B6D4 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 8px 24px rgba(6, 182, 212, 0.40)',
              border: '1px solid rgba(255, 255, 255, 0.25)'
            }}
          >
            <ShieldCheck size={32} color="#FFFFFF" />
          </div>

          {/* Subheading / Branding Pill */}
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '4px 12px',
              borderRadius: '20px',
              background: 'rgba(6, 182, 212, 0.12)',
              border: '1px solid rgba(6, 182, 212, 0.30)',
              marginBottom: '10px'
            }}
          >
            <Sparkles size={12} style={{ color: '#38BDF8' }} />
            <span
              style={{
                fontSize: '10.5px',
                fontWeight: 800,
                letterSpacing: '1px',
                textTransform: 'uppercase',
                color: '#38BDF8'
              }}
            >
              CPSC Admin Portal
            </span>
          </div>

          <h2
            id="welcome-modal-title"
            style={{
              margin: '0 0 8px 0',
              fontSize: '24px',
              fontWeight: 800,
              color: '#F0F9FF',
              letterSpacing: '-0.3px',
              lineHeight: 1.2
            }}
          >
            Welcome to Smart Tracking
          </h2>

          <p
            id="welcome-modal-desc"
            style={{
              margin: 0,
              fontSize: '13px',
              color: '#94A3B8',
              lineHeight: 1.5
            }}
          >
            Please enter your name and PS number to complete your initial administrator setup.
          </p>
        </div>

        {/* Form Inputs */}
        <form onSubmit={handleSubmit} noValidate>
          {/* Field 1: Enter Your Name */}
          <div style={{ marginBottom: '18px' }}>
            <label
              htmlFor="welcome-input-name"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                fontSize: '12.5px',
                fontWeight: 700,
                color: '#E2E8F0',
                marginBottom: '8px'
              }}
            >
              <span>
                Enter Your Name <span style={{ color: '#F87171' }}>*</span>
              </span>
              {touched.name && isNameEmpty && (
                <span style={{ fontSize: '11px', color: '#F87171', fontWeight: 600 }}>Required</span>
              )}
            </label>
            <div
              style={{
                position: 'relative',
                display: 'flex',
                alignItems: 'center'
              }}
            >
              <div
                style={{
                  position: 'absolute',
                  left: '14px',
                  display: 'flex',
                  alignItems: 'center',
                  color: isNameEmpty && touched.name ? '#F87171' : '#06B6D4',
                  pointerEvents: 'none'
                }}
              >
                <User size={18} />
              </div>
              <input
                ref={nameInputRef}
                id="welcome-input-name"
                name="name"
                type="text"
                autoComplete="name"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (errorMessage) setErrorMessage('');
                }}
                onBlur={() => setTouched((prev) => ({ ...prev, name: true }))}
                placeholder="e.g. Jeevaprasanth"
                style={{
                  width: '100%',
                  padding: '13px 14px 13px 44px',
                  borderRadius: '12px',
                  background: 'rgba(15, 23, 42, 0.75)',
                  border: `1.5px solid ${touched.name && isNameEmpty ? '#EF4444' : 'rgba(6, 182, 212, 0.35)'}`,
                  color: '#FFFFFF',
                  fontSize: '14px',
                  fontWeight: 500,
                  outline: 'none',
                  boxSizing: 'border-box',
                  transition: 'border-color 0.15s ease, box-shadow 0.15s ease'
                }}
                onFocus={(e) => {
                  e.target.style.borderColor = '#06B6D4';
                  e.target.style.boxShadow = '0 0 0 3px rgba(6, 182, 212, 0.22)';
                }}
                onBlurCapture={(e) => {
                  e.target.style.borderColor = touched.name && isNameEmpty ? '#EF4444' : 'rgba(6, 182, 212, 0.35)';
                  e.target.style.boxShadow = 'none';
                }}
              />
            </div>
          </div>

          {/* Field 2: Enter Your PS No. */}
          <div style={{ marginBottom: '24px' }}>
            <label
              htmlFor="welcome-input-psno"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                fontSize: '12.5px',
                fontWeight: 700,
                color: '#E2E8F0',
                marginBottom: '8px'
              }}
            >
              <span>
                Enter Your PS No. <span style={{ color: '#F87171' }}>*</span>
              </span>
              {touched.psNo && isPsNoEmpty && (
                <span style={{ fontSize: '11px', color: '#F87171', fontWeight: 600 }}>Required</span>
              )}
            </label>
            <div
              style={{
                position: 'relative',
                display: 'flex',
                alignItems: 'center'
              }}
            >
              <div
                style={{
                  position: 'absolute',
                  left: '14px',
                  display: 'flex',
                  alignItems: 'center',
                  color: isPsNoEmpty && touched.psNo ? '#F87171' : '#06B6D4',
                  pointerEvents: 'none'
                }}
              >
                <BadgeCheck size={18} />
              </div>
              <input
                id="welcome-input-psno"
                name="psNo"
                type="text"
                autoComplete="off"
                value={psNo}
                onChange={(e) => {
                  setPsNo(e.target.value);
                  if (errorMessage) setErrorMessage('');
                }}
                onBlur={() => setTouched((prev) => ({ ...prev, psNo: true }))}
                placeholder="e.g. 450590"
                style={{
                  width: '100%',
                  padding: '13px 14px 13px 44px',
                  borderRadius: '12px',
                  background: 'rgba(15, 23, 42, 0.75)',
                  border: `1.5px solid ${touched.psNo && isPsNoEmpty ? '#EF4444' : 'rgba(6, 182, 212, 0.35)'}`,
                  color: '#FFFFFF',
                  fontSize: '14px',
                  fontWeight: 500,
                  outline: 'none',
                  boxSizing: 'border-box',
                  fontFamily: 'var(--font-mono, monospace)',
                  transition: 'border-color 0.15s ease, box-shadow 0.15s ease'
                }}
                onFocus={(e) => {
                  e.target.style.borderColor = '#06B6D4';
                  e.target.style.boxShadow = '0 0 0 3px rgba(6, 182, 212, 0.22)';
                }}
                onBlurCapture={(e) => {
                  e.target.style.borderColor = touched.psNo && isPsNoEmpty ? '#EF4444' : 'rgba(6, 182, 212, 0.35)';
                  e.target.style.boxShadow = 'none';
                }}
              />
            </div>
          </div>

          {/* Error Banner */}
          {errorMessage && (
            <div
              role="alert"
              style={{
                marginBottom: '18px',
                padding: '10px 14px',
                borderRadius: '10px',
                background: 'rgba(239, 68, 68, 0.14)',
                border: '1px solid rgba(239, 68, 68, 0.35)',
                color: '#FCA5A5',
                fontSize: '12.5px',
                fontWeight: 600,
                textAlign: 'center'
              }}
            >
              {errorMessage}
            </div>
          )}

          {/* Continue Button */}
          <button
            type="submit"
            disabled={!isFormValid}
            style={{
              width: '100%',
              padding: '14px 20px',
              borderRadius: '14px',
              background: isFormValid
                ? 'linear-gradient(135deg, #0284C7 0%, #06B6D4 100%)'
                : 'rgba(6, 182, 212, 0.25)',
              border: isFormValid
                ? '1px solid rgba(255, 255, 255, 0.25)'
                : '1px solid rgba(6, 182, 212, 0.20)',
              color: isFormValid ? '#FFFFFF' : '#94A3B8',
              fontSize: '15px',
              fontWeight: 800,
              letterSpacing: '0.3px',
              cursor: isFormValid ? 'pointer' : 'not-allowed',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '10px',
              boxShadow: isFormValid ? '0 6px 20px rgba(6, 182, 212, 0.40)' : 'none',
              transition: 'transform 0.15s ease, box-shadow 0.15s ease, background 0.15s ease',
              opacity: isFormValid ? 1 : 0.6
            }}
            onMouseEnter={(e) => {
              if (isFormValid) {
                e.currentTarget.style.transform = 'translateY(-1px)';
                e.currentTarget.style.boxShadow = '0 8px 24px rgba(6, 182, 212, 0.50)';
              }
            }}
            onMouseLeave={(e) => {
              if (isFormValid) {
                e.currentTarget.style.transform = 'none';
                e.currentTarget.style.boxShadow = '0 6px 20px rgba(6, 182, 212, 0.40)';
              }
            }}
          >
            <span>Save & Continue</span>
            <ArrowRight size={18} />
          </button>
        </form>

        {/* Footer Note */}
        <div
          style={{
            marginTop: '20px',
            textAlign: 'center',
            fontSize: '11px',
            color: '#64748B'
          }}
        >
          One-time setup. Stored persistently for your administrator profile.
        </div>
      </div>
    </div>
  );
}
