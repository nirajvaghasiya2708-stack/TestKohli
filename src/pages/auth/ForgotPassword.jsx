import React, { useState } from 'react';
import { supabase } from '../../lib/supabase.js';
import { isEmail } from '../../lib/format.js';
import { PkCardPage, PkField, PkLink, PkPrimary, S } from '../proto/pk.jsx';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [state, setState] = useState({ busy: false, sent: false, err: '' });
  const submit = async (e) => {
    e.preventDefault();
    if (!isEmail(email)) { setState({ busy: false, sent: false, err: 'Enter a valid email' }); return; }
    setState({ busy: true, sent: false, err: '' });
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/reset-password` });
    setState({ busy: false, sent: !error, err: error ? error.message : '' });
  };
  return (
    <PkCardPage title="Reset your password" intro="Enter your email and we'll send you a link to choose a new password." onSubmit={submit}>
      <PkField label="Email" type="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
      {state.err ? <p role="alert" style={S.err}>{state.err}</p> : null}
      {state.sent ? <p role="status" style={S.ok}>If an account exists for {email}, a reset link is on its way. Check your inbox.</p> : null}
      <PkPrimary busy={state.busy}>Send reset link</PkPrimary>
      <p style={S.small}><PkLink to="/login">Back to log in</PkLink></p>
    </PkCardPage>
  );
}
