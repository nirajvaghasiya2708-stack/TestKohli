import React, { useState } from 'react';
import { Link } from '../../lib/router.jsx';
import { supabase } from '../../lib/supabase.js';
import { isEmail } from '../../lib/format.js';
import { Alert, Button, Field } from '../../components/ui.jsx';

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
    <main className="page"><div className="wrap narrow">
      <form className="auth-card" onSubmit={submit} noValidate>
        <h1>Reset your password</h1>
        <p className="muted">Enter your email and we'll send you a link to choose a new password.</p>
        <Field label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <Alert kind="error">{state.err}</Alert>
        {state.sent ? <Alert kind="success">If an account exists for {email}, a reset link is on its way. Check your inbox.</Alert> : null}
        <Button type="submit" size="lg" busy={state.busy}>Send reset link</Button>
        <Link to="/login" className="link">Back to log in</Link>
      </form>
    </div></main>
  );
}
