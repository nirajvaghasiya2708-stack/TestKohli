import React, { useEffect, useState } from 'react';
import { Link, navigate, useQueryParam } from '../lib/router.jsx';
import { callFunction, supabase } from '../lib/supabase.js';
import { useAuth } from '../lib/auth.jsx';
import { useSettings } from '../lib/settings.js';
import { useLoad, must } from '../lib/useLoad.js';
import { PLAN_INFO, addMinutes, digits, fmtClock, isEmail, money } from '../lib/format.js';
import { Alert, Button, Check, Field, Loading, Steps } from '../components/ui.jsx';

function PlanTabs({ plan }) {
  return (
    <div className="steps" role="tablist" aria-label="Course">
      {['p1', 'p2', 'p3'].map((p) => (
        <Link key={p} to={`/enroll?plan=${p}`} role="tab" aria-selected={plan === p ? 'true' : 'false'} className={`btn btn-sm ${plan === p ? 'btn-dark' : 'btn-outline'}`}>{PLAN_INFO[p].short}</Link>
      ))}
    </div>
  );
}

function Phase3Request() {
  const { profile } = useAuth();
  const s = useSettings();
  const [f, setF] = useState({ full_name: profile?.full_name || '', email: profile?.email || '', whatsapp: profile?.whatsapp || profile?.phone || '', message: '' });
  const [st, setSt] = useState({ busy: false, ok: false, err: '' });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault();
    if (!f.full_name.trim() || !isEmail(f.email) || digits(f.whatsapp).length < 7) { setSt({ busy: false, ok: false, err: 'Please enter your name, email and WhatsApp number.' }); return; }
    setSt({ busy: true, ok: false, err: '' });
    const { error } = await supabase.from('inquiries').insert({ kind: 'phase3', interest: 'Phase 3 – 1:1 with Kohli', student_id: profile?.id ?? null, ...f });
    setSt({ busy: false, ok: !error, err: error ? 'Sorry, the request could not be sent. Please try again.' : '' });
  };
  return (
    <form className="auth-card" onSubmit={submit} noValidate>
      <h2>Request your 1:1 sessions with Kohli</h2>
      <p className="muted">{PLAN_INFO.p3.detail}. Sessions are {money(s.price_p3_cents)} each. Tell us when you're free; our team will set up your schedule on WhatsApp, then you pay per session.</p>
      <div className="form-grid">
        <Field label="Full name" value={f.full_name} onChange={set('full_name')} autoComplete="name" />
        <Field label="WhatsApp number" type="tel" value={f.whatsapp} onChange={set('whatsapp')} autoComplete="tel" />
      </div>
      <Field label="Email" type="email" value={f.email} onChange={set('email')} autoComplete="email" />
      <Field label="When are you free? Your current level?" as="textarea" value={f.message} onChange={set('message')} maxLength={4000} />
      <Alert kind="error">{st.err}</Alert>
      {st.ok ? <Alert kind="success">Request sent! Our team will contact you on WhatsApp to plan your sessions.</Alert> : null}
      <Button type="submit" size="lg" busy={st.busy} disabled={st.ok}>Send request</Button>
    </form>
  );
}

export default function Enroll() {
  const rawPlan = useQueryParam('plan');
  const plan = ['p1', 'p2', 'p3'].includes(rawPlan) ? rawPlan : 'p1';
  const cancelled = useQueryParam('cancelled');
  const { user, ready, isStaff } = useAuth();
  const s = useSettings();
  const [batch, setBatch] = useState('');
  const [agree, setAgree] = useState(false);
  const [st, setSt] = useState({ busy: false, err: '' });
  const info = PLAN_INFO[plan];
  const price = s[info.priceKey];

  const data = useLoad(async () => {
    if (plan === 'p3' || !user) return null;
    const [batches, mine] = await Promise.all([
      supabase.rpc('public_batches').then(must),
      supabase.from('enrollments').select('*').eq('student_id', user.id).then(must),
    ]);
    return { batches: (batches || []).filter((b) => b.course === 'all' || b.course === plan), mine: mine || [] };
  }, [plan, user?.id]);
  useEffect(() => { setBatch(''); setSt({ busy: false, err: '' }); }, [plan]);

  const pay = async () => {
    if (!batch) { setSt({ busy: false, err: 'Please choose a batch.' }); return; }
    if (!agree) { setSt({ busy: false, err: 'Please confirm the three commitments.' }); return; }
    setSt({ busy: true, err: '' });
    const { data: r, error } = await callFunction('create-checkout', { type: 'course', plan, batch_id: batch });
    if (error) { setSt({ busy: false, err: error.message }); data.reload(); return; }
    window.location.href = r.url;
  };

  const head = (
    <div className="stack">
      <p className="eyebrow">Enrol</p>
      <h1 className="page-title">{info.name}</h1>
      <p style={{ color: 'var(--text)' }}>{info.detail}</p>
      <PlanTabs plan={plan} />
      {plan !== 'p3' ? <Steps steps={['Account', 'Batch', 'Payment', 'Done']} current={!user ? 0 : batch ? 2 : 1} /> : null}
    </div>
  );
  let body;
  if (plan === 'p3') body = <Phase3Request />;
  else if (!ready) body = <Loading />;
  else if (!user) {
    body = (
      <div className="auth-card">
        <h2>Create your account to continue</h2>
        <p>Your account is where you'll find your Zoom class, lesson PDFs and daily tasks after you pay.</p>
        <div className="row">
          <Link to={`/signup?next=${encodeURIComponent('/enroll?plan=' + plan)}`} className="btn btn-primary btn-lg">Create account</Link>
          <Link to={`/login?next=${encodeURIComponent('/enroll?plan=' + plan)}`} className="btn btn-outline btn-lg">I already have an account</Link>
        </div>
      </div>
    );
  } else if (isStaff) body = <Alert kind="info">You're logged in with a team account. Students enrol with their own account.</Alert>;
  else if (!data.data) body = data.error ? <Alert kind="error">{data.error}</Alert> : <Loading />;
  else if (data.error) body = <Alert kind="error">{data.error}</Alert>;
  else {
    const paid = data.data.mine.find((e) => e.plan === plan && e.status === 'paid');
    if (paid) {
      body = <div className="auth-card"><h2>You're already enrolled</h2><p>You have already paid for this course.</p><Link to="/portal" className="btn btn-dark">Go to my portal</Link></div>;
    } else {
      body = (
        <div className="auth-card">
          {cancelled ? <Alert kind="warn">Payment cancelled. Nothing was charged. You can try again below.</Alert> : null}
          <h2>1. Choose your batch</h2>
          <p className="muted small">Every class is 2 hours, live on Zoom. Times are Toronto time (ET).</p>
          {data.data.batches.length ? (
            <div className="choice-grid">
              {data.data.batches.map((b) => {
                const full = b.seats_left <= 0;
                return (
                  <button key={b.id} type="button" className="choice" aria-pressed={batch === b.id ? 'true' : 'false'} aria-disabled={full ? 'true' : 'false'}
                    onClick={() => !full && setBatch(b.id)}>
                    <span className="choice-title">{b.name}</span>
                    <span>{fmtClock(b.start_time)} – {fmtClock(addMinutes(b.start_time, b.duration_min))} ET</span>
                    <span className="muted small">{b.days}{b.starts_on ? ` · starts ${b.starts_on}` : ''}</span>
                    <span className="seatbar" aria-hidden="true"><i style={{ width: `${Math.min(100, (b.taken / b.seats) * 100)}%`, background: full ? 'var(--red)' : undefined }} /></span>
                    <span className="small" style={{ fontWeight: 800, color: full ? 'var(--red-dark)' : 'var(--green)' }}>{full ? 'Batch full' : `${b.seats_left} of ${b.seats} seats left`}</span>
                  </button>
                );
              })}
            </div>
          ) : <Alert kind="info">There are no open batches for this course right now. Please contact us and we'll add you to the next one.</Alert>}
          <h2>2. Your commitment</h2>
          <Check checked={agree} onChange={setAgree}>I will turn on my video in every lecture, finish my homework before class and complete my self-practice exercises.</Check>
          <div className="summary">
            <div className="summary-row"><span>{info.name}</span><b>{money(price)}</b></div>
            <div className="summary-row summary-total"><span>Total</span><span>{money(price)}</span></div>
          </div>
          <Alert kind="error">{st.err}</Alert>
          <Button size="lg" busy={st.busy} onClick={pay}>Pay {money(price)} with Stripe</Button>
          <p className="muted small">Secure payment via Stripe · Prices in CAD. Your seat is held for 30 minutes while you pay.</p>
        </div>
      );
    }
  }
  return <main className="page"><div className="wrap mid stack">{head}{body}</div></main>;
}
