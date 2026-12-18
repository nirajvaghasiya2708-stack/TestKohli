import React, { useState } from 'react';
import { Link, navigate } from '../../lib/router.jsx';
import { supabase } from '../../lib/supabase.js';
import { useAuth } from '../../lib/auth.jsx';
import { Alert, Button, Field, Loading } from '../../components/ui.jsx';

export default function ResetPassword() {
  const { user, ready } = useAuth();
  const [pw, setPw] = useState({ a: '', b: '' });
  const [state, setState] = useState({ busy: false, err: '', ok: false });
  if (!ready) return <main className="page"><div className="wrap narrow"><Loading /></div></main>;
  if (!user) {
    return (
      <main className="page"><div className="wrap narrow"><div className="auth-card">
        <h1>Link expired</h1><p>This password link is no longer valid. Please ask for a new one.</p>
        <Link to="/forgot-password" className="btn btn-dark">Send a new link</Link>
      </div></div></main>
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
    <main className="page"><div className="wrap narrow">
      <form className="auth-card" onSubmit={submit} noValidate>
        <h1>Choose a new password</h1>
        <Field label="New password" type="password" autoComplete="new-password" value={pw.a} onChange={(e) => setPw({ ...pw, a: e.target.value })} hint="At least 8 characters" />
        <Field label="Confirm new password" type="password" autoComplete="new-password" value={pw.b} onChange={(e) => setPw({ ...pw, b: e.target.value })} />
        <Alert kind="error">{state.err}</Alert>
        {state.ok ? <Alert kind="success">Password changed. Taking you to your portal…</Alert> : null}
        <Button type="submit" size="lg" busy={state.busy}>Save new password</Button>
      </form>
    </div></main>
  );
}
