// Building blocks with the exact inline styles of the approved prototype (Portal.dc.html),
// for screens that the prototype didn't have (sign-up, forgot password, …) so they look the same.
import React from 'react';
import { navigate } from '../../lib/router.jsx';

export const C = { ink: '#0E2350', red: '#C92636', muted: '#5C677E', sub: '#415276', line: '#D4D9E4', line2: '#E2E6EE', bg: '#F4F7FC', green: '#1E7A3C' };
export const S = {
  main: { maxWidth: '480px', margin: '0 auto', padding: '64px 24px 96px', display: 'flex', flexDirection: 'column', gap: '20px' },
  head: { textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '8px', alignItems: 'center' },
  h1: { fontSize: '32px' },
  card: { background: '#FFFFFF', border: '1px solid #D4D9E4', borderRadius: '22px', padding: '26px', display: 'flex', flexDirection: 'column', gap: '16px' },
  label: { display: 'flex', flexDirection: 'column', gap: '6px', fontWeight: '700', fontSize: '14px' },
  input: { fontSize: '16px', fontWeight: '500', padding: '13px 14px', borderRadius: '12px', border: '1px solid #D4D9E4', background: '#F4F7FC' },
  err: { color: '#C92636', fontWeight: '700' },
  ok: { color: '#1E7A3C', fontWeight: '700' },
  primary: { cursor: 'pointer', border: '0', background: '#C92636', color: '#FFFFFF', fontWeight: '800', fontSize: '17px', padding: '15px', borderRadius: '12px' },
  small: { fontSize: '13px', color: '#5C677E', textAlign: 'center' },
  link: { cursor: 'pointer', background: 'none', border: '0', padding: '12px 4px', minHeight: '44px', color: '#C92636', fontWeight: '800', textDecoration: 'underline' },
};

export const spa = (to) => (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return; e.preventDefault(); navigate(to); };

export function PkField({ label, ...p }) {
  return <label style={S.label}>{label}<input {...p} style={{ ...S.input, ...(p.style || {}) }} /></label>;
}
export function PkLink({ to, children }) {
  return <a href={to} onClick={spa(to)} style={{ ...S.link, display: 'inline-block' }}>{children}</a>;
}
export function PkPrimary({ busy, children, ...p }) {
  return <button type="submit" disabled={busy} {...p} style={{ ...S.primary, opacity: busy ? 0.7 : 1, ...(p.style || {}) }}>{busy ? 'Please wait…' : children}</button>;
}
export function PkCardPage({ title, intro, children, onSubmit }) {
  return (
    <main style={S.main}>
      <div style={S.head}><h1 style={S.h1}>{title}</h1>{intro ? <p style={{ color: '#415276' }}>{intro}</p> : null}</div>
      <form style={S.card} onSubmit={onSubmit} noValidate>{children}</form>
    </main>
  );
}
