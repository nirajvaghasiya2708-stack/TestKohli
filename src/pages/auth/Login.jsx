import React, { useEffect, useState } from 'react';
import { Link, navigate, useQueryParam } from '../../lib/router.jsx';
import { supabase } from '../../lib/supabase.js';
import { useAuth } from '../../lib/auth.jsx';
import { Alert, Button, Field } from '../../components/ui.jsx';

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
  return (
    <main className="page"><div className="wrap narrow">
      <form className="auth-card" onSubmit={submit} noValidate>
        <h1>Log in</h1>
        <p className="muted">Students, tutors and admins all log in here.</p>
        {confirmed ? <Alert kind="success">Your email is confirmed. You can log in now.</Alert> : null}
        <Field label="Email" type="email" autoComplete="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        <Field label="Password" type="password" autoComplete="current-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
        <Alert kind="error">{err}</Alert>
        <Button type="submit" size="lg" busy={busy}>Log in</Button>
        <div className="row-between small">
          <Link to="/forgot-password" className="link">Forgot your password?</Link>
          <Link to={`/signup?next=${encodeURIComponent(next)}`} className="link">Create a student account</Link>
        </div>
      </form>
    </div></main>
  );
}
