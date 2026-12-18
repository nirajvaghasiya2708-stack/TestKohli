import React, { useEffect, useState } from 'react';
import { Link, navigate, useQueryParam } from '../../lib/router.jsx';
import { supabase } from '../../lib/supabase.js';
import { useAuth } from '../../lib/auth.jsx';
import { digits, isEmail } from '../../lib/format.js';
import { Alert, Button, Check, Field } from '../../components/ui.jsx';
import { safeNext } from './Login.jsx';

export default function Signup() {
  const next = safeNext(useQueryParam('next'), '/enroll');
  const { user, ready } = useAuth();
  const [f, setF] = useState({ full_name: '', email: '', phone: '', whatsapp: '', password: '', password2: '' });
  const [same, setSame] = useState(true);
  const [errs, setErrs] = useState({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { if (ready && user && !done) navigate(next, { replace: true }); }, [ready, user, next, done]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    const x = {};
    if (!f.full_name.trim()) x.full_name = 'Enter your full name';
    if (!isEmail(f.email)) x.email = 'Enter a valid email';
    if (digits(f.phone).length < 7) x.phone = 'Enter a valid phone number';
    if (!same && digits(f.whatsapp).length < 7) x.whatsapp = 'Enter a valid WhatsApp number';
    if (f.password.length < 8) x.password = 'Use at least 8 characters';
    else if (f.password !== f.password2) x.password2 = 'The passwords do not match';
    setErrs(x); setErr('');
    if (Object.keys(x).length) return;
    setBusy(true);
    const { data, error } = await supabase.auth.signUp({
      email: f.email.trim().toLowerCase(), password: f.password,
      options: {
        data: { full_name: f.full_name.trim(), phone: f.phone.trim(), whatsapp: (same ? f.phone : f.whatsapp).trim() },
        emailRedirectTo: `${window.location.origin}/login?confirmed=1&next=${encodeURIComponent(next)}`,
      },
    });
    setBusy(false);
    if (error) { setErr(/registered|exists/i.test(error.message) ? 'An account with this email already exists. Please log in.' : error.message); return; }
    if (!data.session) setDone(true); // email confirmation is switched on
  };

  if (done) {
    return (
      <main className="page"><div className="wrap narrow"><div className="auth-card">
        <h1>Check your email</h1>
        <p>We sent a confirmation link to <b>{f.email}</b>. Open it to activate your account, then log in to continue.</p>
        <Link to={`/login?next=${encodeURIComponent(next)}`} className="btn btn-dark">Go to log in</Link>
      </div></div></main>
    );
  }
  return (
    <main className="page"><div className="wrap narrow">
      <form className="auth-card" onSubmit={submit} noValidate>
        <h1>Create your student account</h1>
        <p className="muted">You'll use this account to enrol, join your Zoom classes and open your course material.</p>
        <Field label="Full name" autoComplete="name" value={f.full_name} onChange={set('full_name')} error={errs.full_name} />
        <Field label="Email (your login)" type="email" autoComplete="email" value={f.email} onChange={set('email')} error={errs.email} />
        <Field label="Phone" type="tel" autoComplete="tel" value={f.phone} onChange={set('phone')} error={errs.phone} />
        <Check checked={same} onChange={setSame}>My WhatsApp number is the same</Check>
        {!same ? <Field label="WhatsApp number" type="tel" value={f.whatsapp} onChange={set('whatsapp')} error={errs.whatsapp} /> : null}
        <div className="form-grid">
          <Field label="Password" type="password" autoComplete="new-password" value={f.password} onChange={set('password')} error={errs.password} hint="At least 8 characters" />
          <Field label="Confirm password" type="password" autoComplete="new-password" value={f.password2} onChange={set('password2')} error={errs.password2} />
        </div>
        <Alert kind="error">{err}</Alert>
        <Button type="submit" size="lg" busy={busy}>Create account</Button>
        <p className="small">Already have an account? <Link to={`/login?next=${encodeURIComponent(next)}`} className="link">Log in</Link></p>
      </form>
    </div></main>
  );
}
