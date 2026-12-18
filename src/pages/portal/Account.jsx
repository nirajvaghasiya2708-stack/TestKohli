import React, { useState } from 'react';
import { supabase } from '../../lib/supabase.js';
import { useAuth } from '../../lib/auth.jsx';
import { digits } from '../../lib/format.js';
import { Button, Card, Field, Flash, useFlash } from '../../components/ui.jsx';
import { PageHead } from './shared.jsx';

export default function Account() {
  const { profile, refresh } = useAuth();
  const [f, setF] = useState({ full_name: profile.full_name, phone: profile.phone, whatsapp: profile.whatsapp });
  const [pw, setPw] = useState({ a: '', b: '' });
  const [busy, setBusy] = useState('');
  const [msg, flash] = useFlash();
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
  return (
    <>
      <PageHead title="My account" sub={profile.email} />
      <Flash msg={msg} />
      <div className="grid-2">
        <Card title="Your details">
          <Field label="Full name" value={f.full_name} onChange={(e) => setF({ ...f, full_name: e.target.value })} autoComplete="name" />
          <Field label="Phone" type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} autoComplete="tel" />
          <Field label="WhatsApp" type="tel" value={f.whatsapp} onChange={(e) => setF({ ...f, whatsapp: e.target.value })} />
          <Button busy={busy === 'p'} onClick={save} style={{ alignSelf: 'flex-start' }}>Save details</Button>
        </Card>
        <Card title="Change password">
          <Field label="New password" type="password" autoComplete="new-password" value={pw.a} onChange={(e) => setPw({ ...pw, a: e.target.value })} hint="At least 8 characters" />
          <Field label="Confirm new password" type="password" autoComplete="new-password" value={pw.b} onChange={(e) => setPw({ ...pw, b: e.target.value })} />
          <Button variant="dark" busy={busy === 'w'} onClick={changePw} style={{ alignSelf: 'flex-start' }}>Change password</Button>
        </Card>
      </div>
    </>
  );
}
