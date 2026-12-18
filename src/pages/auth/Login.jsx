import React, { useEffect, useState } from 'react';
import { Link, navigate, useQueryParam } from '../../lib/router.jsx';
import { supabase } from '../../lib/supabase.js';
import { useAuth } from '../../lib/auth.jsx';
import { PkCardPage, PkField, PkLink, PkPrimary, S } from '../proto/pk.jsx';

export const safeNext = (n, fallback = '/portal') => (n && n.startsWith('/') && !n.startsWith('//') ? n : fallback);

export default function Login() {
  const next = safeNext(useQueryParam('next'));
  const confirmed = useQueryParam('confirmed');
  const { user, ready } = useAuth();
  const [f, setF] = useState({ email: '', password: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { if (ready && user) navigate(next, { replace: true }); }, [ready, user, next]);
  const submit = async (e) => {
    e.preventDefault();
    setErr(''); setBusy(true);
    const { error } = await supabase.auth.signInWithPassword({ email: f.email.trim(), password: f.password });
    setBusy(false);
    if (error) setErr(/confirm/i.test(error.message) ? 'Please confirm your email first. Check your inbox for the link we sent.'
      : /banned/i.test(error.message) ? 'This account is suspended. Please contact us on WhatsApp or by email.'
      : /rate|too many/i.test(error.message) ? 'Too many tries. Please wait a few minutes and try again.'
      : 'Incorrect email or password.');
  };
  // Same markup and styles as the prototype's "Log in to your portal" screen.
  return (
    <PkCardPage title="Log in to your portal" intro="Students and teachers use the same login." onSubmit={submit}>
      {confirmed ? <p role="status" style={S.ok}>Your email is confirmed. You can log in now.</p> : null}
      <PkField label="Email" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} autoComplete="username" placeholder="you@example.com" />
      <PkField label="Password" type="password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} autoComplete="current-password" />
      {err ? <p role="alert" style={S.err}>{err}</p> : null}
      <PkPrimary busy={busy}>Log in</PkPrimary>
      <p style={S.small}>New student? <PkLink to="/enroll">Enroll in a course</PkLink> · <PkLink to={`/signup?next=${encodeURIComponent(next)}`}>Create an account</PkLink></p>
      <p style={{ ...S.small, marginTop: '-12px' }}><PkLink to="/forgot-password">Forgot your password?</PkLink></p>
    </PkCardPage>
  );
}
