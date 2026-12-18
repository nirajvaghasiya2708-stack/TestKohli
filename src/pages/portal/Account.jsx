import React, { useState } from 'react';
import { supabase } from '../../lib/supabase.js';
import { useAuth } from '../../lib/auth.jsx';
import { digits } from '../../lib/format.js';


export default function Account() {
  const { profile, refresh } = useAuth();
  const [f, setF] = useState({ full_name: profile.full_name, phone: profile.phone, whatsapp: profile.whatsapp });
  const [pw, setPw] = useState({ a: '', b: '' });
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState(null);
  const flash = (kind, text) => { setMsg({ kind, text }); };
  const save = async () => {
    if (!f.full_name.trim()) return flash('error', 'Enter your name');
    if (f.phone && digits(f.phone).length < 7) return flash('error', 'Enter a valid phone number');
    setBusy('p');
    const { error } = await supabase.from('profiles').update({ full_name: f.full_name.trim(), phone: f.phone.trim(), whatsapp: f.whatsapp.trim() }).eq('id', profile.id);
    setBusy('');
    if (error) return flash('error', error.message);
    await refresh(); flash('success', 'Saved.');
  };
  const changePw = async () => {
    if (pw.a.length < 8) return flash('error', 'Use at least 8 characters');
    if (pw.a !== pw.b) return flash('error', 'The passwords do not match');
    setBusy('w');
    const { error } = await supabase.auth.updateUser({ password: pw.a });
    setBusy('');
    if (error) return flash('error', error.message);
    setPw({ a: '', b: '' }); flash('success', 'Password changed.');
  };
  const lbl = { display: 'flex', flexDirection: 'column', gap: '6px', fontWeight: '700', fontSize: '14px' };
  const inp = { fontSize: '16px', fontWeight: '500', padding: '13px 14px', borderRadius: '12px', border: '1px solid #D4D9E4', background: '#F4F7FC' };
  const box = { background: '#FFFFFF', border: '1px solid #D4D9E4', borderRadius: '24px', padding: 'clamp(18px, 3vw, 24px)', display: 'flex', flexDirection: 'column', gap: '14px', minWidth: 0 };
  const red = (busyNow) => ({ cursor: 'pointer', alignSelf: 'flex-start', border: '0', background: '#C92636', color: '#FFFFFF', fontWeight: '800', padding: '13px 20px', borderRadius: '12px', opacity: busyNow ? 0.7 : 1 });
  return (
    <>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}><p style={{ fontSize: '13px', fontWeight: '800', color: '#2B4C8C', letterSpacing: '0.08em' }}>MY ACCOUNT · {String(profile.email).toUpperCase()}</p><h2 style={{ fontSize: 'clamp(24px, 4vw, 30px)' }}>Your details and password</h2></div>
      {msg ? <p role={msg.kind === 'error' ? 'alert' : 'status'} style={{ fontWeight: '700', borderRadius: '12px', padding: '12px 14px', background: msg.kind === 'error' ? '#FBEAEB' : '#E6F4EA', color: msg.kind === 'error' ? '#A81E2C' : '#1E7A3C' }}>{msg.text}</p> : null}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))', gap: '16px', alignItems: 'start' }}>
        <section style={box}>
          <h3 style={{ fontSize: '20px' }}>Your details</h3>
          <label style={lbl}>Full name<input style={inp} value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} autoComplete="name" /></label>
          <label style={lbl}>Phone<input style={inp} type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} autoComplete="tel" /></label>
          <label style={lbl}>WhatsApp<input style={inp} type="tel" value={f.whatsapp} onChange={(e) => setF({ ...f, whatsapp: e.target.value })} /></label>
          <button type="button" disabled={busy === 'p'} onClick={save} style={red(busy === 'p')}>{busy === 'p' ? 'Saving…' : 'Save details'}</button>
        </section>
        <section style={box}>
          <h3 style={{ fontSize: '20px' }}>Change password</h3>
          <label style={lbl}>New password<input style={inp} type="password" autoComplete="new-password" placeholder="At least 8 characters" value={pw.a} onChange={(e) => setPw({ ...pw, a: e.target.value })} /></label>
          <label style={lbl}>Confirm new password<input style={inp} type="password" autoComplete="new-password" value={pw.b} onChange={(e) => setPw({ ...pw, b: e.target.value })} /></label>
          <button type="button" disabled={busy === 'w'} onClick={changePw} style={{ ...red(busy === 'w'), background: '#0E2350' }}>{busy === 'w' ? 'Saving…' : 'Change password'}</button>
        </section>
      </div>
    </>
  );
}
