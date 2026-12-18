// Checkout pieces with the exact markup and inline styles of the approved prototype (Portal.dc.html → CHECKOUT).
// Used by Enroll (courses), Consultation (1:1, no account needed) and Sign-up.
import React from 'react';
import { navigate } from '../../lib/router.jsx';

export const lbl = { display: 'flex', flexDirection: 'column', gap: '6px', fontWeight: '700', fontSize: '14px' };
export const inp = (bad) => ({ fontSize: '16px', fontWeight: '500', padding: '13px 14px', borderRadius: '12px', border: `1px solid ${bad ? '#C92636' : '#D4D9E4'}`, background: '#F4F7FC' });
export const errTxt = { color: '#C92636', fontSize: '13px' };
export const alertP = { color: '#B3261E', fontWeight: '700' };
export const warnBox = { background: '#FBEAEB', color: '#A81E2C', fontWeight: '700', borderRadius: '12px', padding: '12px 14px' };
export const okBox = { background: '#E6F4EA', color: '#1E7A3C', fontWeight: '700', borderRadius: '12px', padding: '12px 14px' };
export const noteBox = { display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '14px', color: '#415276', background: '#F1F4F9', borderRadius: '12px', padding: '12px 14px' };
export const cta = { cursor: 'pointer', border: '0', background: '#C92636', color: '#FFFFFF', fontWeight: '800', fontSize: '18px', padding: '17px', borderRadius: '14px' };

export const PLAN_OPTIONS = [
  ['consult', '1:1 consultation with Kohli', 'price_consult_cents', ''],
  ['p1', 'Phase 1 – Full grammar course, Basic → Advanced (4 months)', 'price_p1_cents', ''],
  ['p2', 'Phase 2 – Non-exam-specific practice (1.5 months)', 'price_p2_cents', ''],
  ['p3', 'Phase 3 – 1:1 session with Kohli (2.5 months)', 'price_p3_cents', ' per session'],
];
export const goPlan = (k) => navigate(k === 'consult' ? '/consultation' : `/enroll?plan=${k}`);

/** Step chips + title + white card, as in the prototype. steps = labels, cur = index of the current step. */
export function CheckoutFrame({ steps, cur, title, intro, children, top }) {
  const n = steps.length;
  return (
    <main style={{ maxWidth: '868px', margin: '0 auto', padding: '36px 24px 80px', display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <div className="pk-steps" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px', fontSize: '14px', fontWeight: '700' }}>
        {steps.map((label, i) => {
          const on = i === cur, done = i < cur;
          return (
            <React.Fragment key={i}>
              <span className={`pk-st ${on ? 'is-cur' : ''}`} aria-current={on ? 'step' : undefined} style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', background: on ? '#C92636' : done ? '#E6F4EA' : '#FFFFFF', color: on ? '#FFFFFF' : done ? '#1E7A3C' : '#5C677E', border: `1px solid ${on ? '#C92636' : done ? '#BFE3CB' : '#D4D9E4'}`, padding: '6px 12px 6px 6px', borderRadius: '999px', whiteSpace: 'nowrap' }}>
                <b style={{ width: '22px', height: '22px', borderRadius: '50%', background: on ? '#FFFFFF' : done ? '#1E7A3C' : '#E2E6EE', color: on ? '#C92636' : done ? '#FFFFFF' : '#5C677E', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: '12px' }}>{done ? '✓' : String(i + 1)}</b>
                <span className="pk-stof">Step {i + 1} of {n} · </span>{label}
              </span>
              <span className="pk-dash" style={{ display: i < n - 1 ? 'inline-block' : 'none', width: '22px', height: '2px', background: done ? '#1E7A3C' : '#D4D9E4', borderRadius: '2px' }} />
            </React.Fragment>
          );
        })}
      </div>
      <div className="pk-segs" aria-hidden="true" style={{ display: 'none', gap: '4px', marginTop: '-6px' }}>
        {steps.map((_, i) => <i key={i} style={{ flex: '1 1 0', height: '5px', borderRadius: '3px', background: i < cur ? '#1E7A3C' : i === cur ? '#C92636' : '#D4D9E4', transition: 'background .3s ease' }} />)}
      </div>
      {top}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
        <h1 style={{ fontSize: 'clamp(28px, 5vw, 42px)', lineHeight: '1.08' }}>{title}</h1>
        <p style={{ fontSize: '17px', color: '#415276' }}>{intro}</p>
      </div>
      <div style={{ background: '#FFFFFF', border: '1px solid #D4D9E4', borderRadius: '24px', padding: 'clamp(18px, 4vw, 30px)', display: 'flex', flexDirection: 'column', gap: '22px', animation: 'fkIn .3s ease-out both' }}>
        {children}
      </div>
    </main>
  );
}

export function CourseSelect({ value, settings, money }) {
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontWeight: '800', fontSize: '15px' }}>Your course
      <select value={value} onChange={(e) => goPlan(e.target.value)} style={{ fontSize: '16px', fontWeight: '700', padding: '14px', borderRadius: '12px', border: '2px solid #C92636', background: '#F4F7FC' }}>
        {PLAN_OPTIONS.map(([k, label, key, per]) => <option key={k} value={k}>{label} · {money(settings[key])}{per}</option>)}
      </select>
    </label>
  );
}

export function TextField({ label, error, errorText, ...p }) {
  return (
    <label style={lbl}>{label}
      <input {...p} aria-invalid={error ? 'true' : undefined} style={inp(error)} />
      {error ? <span style={errTxt}>{errorText || error}</span> : null}
    </label>
  );
}

export function CheckLine({ checked, onChange, children }) {
  return (
    <label style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '14px', fontWeight: '700', color: '#415276', cursor: 'pointer', minHeight: '32px' }}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} style={{ width: '20px', height: '20px', accentColor: '#C92636' }} />{children}
    </label>
  );
}

export function NavRow({ onBack, backLabel = '← Back', children, onNext, busy, nextType = 'button' }) {
  return (
    <div className="pk-navrow" style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
      {onBack ? <button type="button" onClick={onBack} style={{ cursor: 'pointer', flex: '0 0 auto', background: '#FFFFFF', color: '#0E2350', border: '1px solid #C3CAD8', fontWeight: '800', fontSize: '16px', padding: '16px 20px', borderRadius: '14px' }}>{backLabel}</button> : null}
      <button type={nextType} onClick={onNext} disabled={busy} style={{ cursor: busy ? 'wait' : 'pointer', flex: '1 1 220px', border: '0', background: '#C92636', color: '#FFFFFF', fontWeight: '800', fontSize: '18px', padding: '16px', borderRadius: '14px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '10px' }}>
        <span aria-hidden="true" style={{ display: busy ? 'inline-block' : 'none', width: '18px', height: '18px', borderRadius: '50%', border: '3px solid rgba(255,255,255,0.35)', borderTopColor: '#FFFFFF', animation: 'fkSpin 0.8s linear infinite' }} />
        <span>{children}</span>
      </button>
    </div>
  );
}

/** Order summary rows: [label, value, weight, size]; the last row is the total. */
export function Summary({ rows }) {
  return (
    <div style={{ border: '1px solid #D4D9E4', borderRadius: '16px', overflow: 'hidden' }}>
      {rows.map((r, i) => (
        <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '14px', padding: '13px 16px', borderTop: '1px solid #E2E6EE', background: i === rows.length - 1 ? '#F4F7FC' : '#FFFFFF' }}>
          <span style={{ fontSize: '13px', fontWeight: '800', letterSpacing: '.06em', color: '#5C677E', flex: '0 0 auto', paddingTop: '2px' }}>{r[0]}</span>
          <span style={{ fontWeight: r[2] || 800, fontSize: r[3] || '15px', textAlign: 'right', minWidth: '0', overflowWrap: 'anywhere' }}>{r[1]}</span>
        </div>
      ))}
    </div>
  );
}

/** The prototype's "Payment · Secured by Stripe" box. On the live site the card form is Stripe's own page, opened by the pay button. */
export function StripeBox({ demo }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
        <h2 style={{ fontSize: '22px' }}>Payment</h2>
        <span style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: '700', color: '#415276' }}><svg aria-hidden="true" width="14" height="16" viewBox="0 0 16 18" fill="none" stroke="#415276" strokeWidth="2"><rect x="1.5" y="8" width="13" height="9" rx="2" /><path d="M4.5 8V5.5a3.5 3.5 0 0 1 7 0V8" /></svg>Secured by Stripe</span>
      </div>
      <div style={{ background: '#F1F4F9', border: '1px solid #D4D9E4', borderRadius: '16px', padding: '18px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
          <span style={{ border: '2px solid #635BFF', background: '#F0EFFF', fontWeight: '800', padding: '9px 14px', borderRadius: '10px' }}>Card</span>
          <span style={{ border: '1px solid #D4D9E4', color: '#415276', fontWeight: '700', padding: '10px 14px', borderRadius: '10px' }}>Apple Pay</span>
          <span style={{ border: '1px solid #D4D9E4', color: '#415276', fontWeight: '700', padding: '10px 14px', borderRadius: '10px' }}>Google Pay</span>
        </div>
        <p style={{ fontSize: '13px', color: '#5C677E' }}>{demo
          ? 'Test mode: no card is needed and nothing is charged.'
          : "The pay button opens Stripe's secure payment page. Card details go straight to Stripe, never to our website. You come back here right after paying."}</p>
      </div>
    </div>
  );
}

/** One batch card (radio) from the prototype's "Choose your class time" step. */
export function BatchCard({ b, on, onPick, timeLabel, icon }) {
  const full = b.seats_left <= 0, left = b.seats_left;
  const fill = Math.round(((b.seats - left) / Math.max(1, b.seats)) * 100);
  return (
    <button type="button" role="radio" aria-checked={on ? 'true' : 'false'} aria-disabled={full ? 'true' : 'false'} onClick={() => !full && onPick()} className="pk-slot"
      style={{ cursor: full ? 'not-allowed' : 'pointer', opacity: full ? 0.6 : 1, textAlign: 'left', font: 'inherit', color: on ? '#FFFFFF' : '#0E2350', background: on ? '#0E2350' : '#FFFFFF', border: `2px solid ${on ? '#0E2350' : '#D4D9E4'}`, borderRadius: '20px', padding: '22px', display: 'flex', flexDirection: 'column', gap: '10px', boxShadow: on ? '0 18px 34px rgba(14,35,80,.25)' : 'none', transition: 'all .25s ease' }}>
      <span style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
        <span style={{ width: '50px', height: '50px', borderRadius: '14px', background: on ? 'rgba(255,255,255,.12)' : '#EAF1FC', color: on ? '#FFD27A' : '#2B4C8C', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '26px' }} aria-hidden="true">{icon}</span>
        <span style={{ width: '26px', height: '26px', borderRadius: '50%', border: `2px solid ${on ? '#FFFFFF' : '#C3CAD8'}`, background: on ? '#FFFFFF' : 'transparent', color: '#0E2350', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '14px', fontWeight: '900' }}>{on ? '✓' : ''}</span>
      </span>
      <span style={{ fontSize: '13px', fontWeight: '800', letterSpacing: '.12em', color: on ? '#A9C8F5' : '#C92636' }}>{b.name.toUpperCase()}</span>
      <span style={{ fontFamily: 'Anton, Impact, sans-serif', fontSize: 'clamp(26px, 5vw, 32px)', lineHeight: '1.05' }}>{timeLabel}</span>
      <span style={{ fontSize: '14px', fontWeight: '600', color: on ? '#DBDEE5' : '#5C677E' }}>Eastern Time (Toronto) · {b.days} · {Math.round(b.duration_min / 60 * 10) / 10} hours on Zoom{b.starts_on ? ` · starts ${b.starts_on}` : ''}</span>
      <span style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: '800', color: on ? '#DBDEE5' : '#5C677E' }}>
        <span style={{ flex: '1', height: '6px', borderRadius: '6px', background: on ? 'rgba(255,255,255,.18)' : '#E2E6EE', overflow: 'hidden' }}><i style={{ display: 'block', height: '100%', width: `${fill}%`, background: left <= 3 ? '#C92636' : on ? '#A9C8F5' : '#2B4C8C', borderRadius: '6px' }} /></span>
        {full ? 'Batch full' : `${left} of ${b.seats} seats left`}
      </span>
    </button>
  );
}

/** The prototype's green-tick confirmation card. */
export function SuccessCard({ children }) {
  return (
    <main style={{ maxWidth: '860px', margin: '0 auto', padding: '56px 24px 80px', display: 'flex', flexDirection: 'column', gap: '24px', animation: 'fkIn 0.35s ease-out both' }}>
      <div style={{ background: '#FFFFFF', border: '1px solid #D4D9E4', borderRadius: '28px', padding: '36px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
        <span aria-hidden="true" style={{ width: '72px', height: '72px', borderRadius: '50%', background: '#1F8A4C', color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '38px', fontWeight: '800' }}>✓</span>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>{children}</div>
      </div>
    </main>
  );
}
export const successH1 = { fontSize: 'clamp(28px, 4.5vw, 40px)', lineHeight: '1.1' };
export const successP = { fontSize: '18px', color: '#415276' };
export const outlineBtn = { alignSelf: 'flex-start', textDecoration: 'none', border: '1px solid #C3CAD8', fontWeight: '800', padding: '14px 22px', borderRadius: '14px', color: '#0E2350', background: '#FFFFFF', cursor: 'pointer' };
export const redBtn = { alignSelf: 'flex-start', textDecoration: 'none', border: '0', background: '#C92636', color: '#FFFFFF', fontWeight: '800', fontSize: '17px', padding: '16px 26px', borderRadius: '14px', cursor: 'pointer' };
export function InfoTile({ k, v, size = '20px', color }) {
  return <div style={{ background: '#F1F4F9', border: '1px solid #D4D9E4', borderRadius: '14px', padding: '14px' }}><p style={{ fontSize: '12px', color: '#5C677E', fontWeight: '800' }}>{k}</p><p style={{ fontWeight: '800', fontSize: size, color, overflowWrap: 'anywhere' }}>{v}</p></div>;
}
export function Loading() { return <p role="status" style={{ color: '#415276', fontWeight: 700 }}>Loading…</p>; }
