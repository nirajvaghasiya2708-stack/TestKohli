// Pop-up box in the prototype's style (white card, 24px corners, navy text, red main button).
import React, { useEffect, useRef } from 'react';

export default function PkModal({ open, title, kicker, onClose, children, wide }) {
  const box = useRef(null);
  const close = useRef(onClose); close.current = onClose;
  useEffect(() => {
    if (!open) return undefined;
    const prev = document.activeElement;
    const k = (e) => { if (e.key === 'Escape') close.current && close.current(); };
    document.addEventListener('keydown', k);
    setTimeout(() => box.current?.querySelector('input, select, textarea, button')?.focus(), 30);
    const o = document.body.style.overflow; document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', k); document.body.style.overflow = o; prev && prev.focus && prev.focus(); };
  }, [open]);
  if (!open) return null;
  return (
    <div className="pk-proto pk-modalwrap" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose && onClose(); }}
      style={{ position: 'fixed', inset: 0, zIndex: 200, background: 'rgba(14,35,80,.45)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: 'clamp(12px, 5vh, 60px) 12px', overflowY: 'auto', fontFamily: 'Manrope, sans-serif', color: '#0E2350', fontSize: '16px', lineHeight: '1.55' }}>
      <div ref={box} role="dialog" aria-modal="true" aria-label={title} className="pk-modal"
        style={{ background: '#FFFFFF', border: '1px solid #D4D9E4', borderRadius: '24px', padding: 'clamp(18px, 4vw, 26px)', width: '100%', maxWidth: wide ? '760px' : '560px', display: 'flex', flexDirection: 'column', gap: '16px', boxShadow: '0 24px 60px rgba(14,35,80,.3)', animation: 'fkIn .25s ease-out both' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px' }}>
          <div style={{ minWidth: 0 }}>{kicker ? <p style={{ fontSize: '12px', fontWeight: '800', color: '#C92636', letterSpacing: '0.08em' }}>{kicker}</p> : null}<h2 style={{ fontSize: '22px' }}>{title}</h2></div>
          <button type="button" onClick={onClose} aria-label="Close" style={{ cursor: 'pointer', flex: '0 0 auto', width: '44px', height: '44px', borderRadius: '12px', border: '1px solid #C3CAD8', background: '#FFFFFF', color: '#0E2350', fontSize: '22px', fontWeight: '800' }}>×</button>
        </div>
        {children}
      </div>
    </div>
  );
}
