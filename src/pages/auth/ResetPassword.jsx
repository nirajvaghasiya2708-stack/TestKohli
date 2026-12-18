import React, { useState } from 'react';
import { navigate } from '../../lib/router.jsx';
import { supabase } from '../../lib/supabase.js';
import { useAuth } from '../../lib/auth.jsx';
import { PkCardPage, PkField, PkLink, PkPrimary, S } from '../proto/pk.jsx';

export default function ResetPassword() {
  const { user, ready } = useAuth();
  const [pw, setPw] = useState({ a: '', b: '' });
  const [state, setState] = useState({ busy: false, err: '', ok: false });
  if (!ready) return <PkCardPage title="Choose a new password" intro="Loading…" />;
  if (!user) {
    return (
      <PkCardPage title="Link expired" intro="This password link is no longer valid. Please ask for a new one.">
        <p style={S.small}><PkLink to="/forgot-password">Send a new link</PkLink></p>
      </PkCardPage>
    );
  }
  const submit = async (e) => {
    e.preventDefault();
    if (pw.a.length < 8) { setState({ busy: false, err: 'Use at least 8 characters', ok: false }); return; }
    if (pw.a !== pw.b) { setState({ busy: false, err: 'The passwords do not match', ok: false }); return; }
    setState({ busy: true, err: '', ok: false });
    const { error } = await supabase.auth.updateUser({ password: pw.a });
    if (error) setState({ busy: false, err: error.message, ok: false });
    else { setState({ busy: false, err: '', ok: true }); setTimeout(() => navigate('/portal'), 1200); }
  };
  return (
    <PkCardPage title="Choose a new password" intro="At least 8 characters." onSubmit={submit}>
      <PkField label="New password" type="password" autoComplete="new-password" value={pw.a} onChange={(e) => setPw({ ...pw, a: e.target.value })} />
      <PkField label="Confirm new password" type="password" autoComplete="new-password" value={pw.b} onChange={(e) => setPw({ ...pw, b: e.target.value })} />
      {state.err ? <p role="alert" style={S.err}>{state.err}</p> : null}
      {state.ok ? <p role="status" style={S.ok}>Password changed. Taking you to your portal…</p> : null}
      <PkPrimary busy={state.busy}>Save new password</PkPrimary>
    </PkCardPage>
  );
}
