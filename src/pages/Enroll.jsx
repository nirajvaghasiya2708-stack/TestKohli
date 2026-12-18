// Enrolment checkout for Phase 1, 2 and 3, in the approved prototype's design (Portal.dc.html → CHECKOUT).
// Phase 1/2: Account → Class time → Payment (Stripe) → Portal.  Phase 3: Account → Request → Done.
import React, { useEffect, useState } from 'react';
import { navigate, useQueryParam } from '../lib/router.jsx';
import { callFunction, supabase } from '../lib/supabase.js';
import { useAuth } from '../lib/auth.jsx';
import { useSettings } from '../lib/settings.js';
import { useLoad, must } from '../lib/useLoad.js';
import { PLAN_INFO, addMinutes, digits, fmtClock, isEmail, money } from '../lib/format.js';
import {
  BatchCard, CheckLine, CheckoutFrame, CourseSelect, Loading, NavRow, StripeBox, Summary, SuccessCard, TextField,
  alertP, cta, noteBox, okBox, outlineBtn, successH1, successP, warnBox,
} from './proto/checkout.jsx';
import { PkLink } from './proto/pk.jsx';

const icon = (t) => { const h = Number(String(t).split(':')[0]); return h < 12 ? '☀' : h < 17 ? '☼' : '☾'; };
export const batchTime = (b) => `${fmtClock(b.start_time)} – ${fmtClock(addMinutes(b.start_time, b.duration_min))}`;

/** The prototype's account step: course, name, email, WhatsApp, level, password. Creates the student account. */
export function AccountForm({ plan, settings, next, cta: ctaLabel, onDone }) {
  const [f, setF] = useState({ full_name: '', email: '', phone: '', level: 'Beginner', password: '', password2: '' });
  const [show, setShow] = useState(false);
  const [tried, setTried] = useState(false);
  const [st, setSt] = useState({ busy: false, err: '', sent: '' });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const ok = { name: f.full_name.trim().length >= 2, email: isEmail(f.email), phone: digits(f.phone).length >= 7, pw: f.password.length >= 8, pw2: !!f.password2 && f.password2 === f.password };
  const submit = async (e) => {
    e.preventDefault();
    setTried(true);
    if (!(ok.name && ok.email && ok.phone && ok.pw && ok.pw2)) return;
    setSt({ busy: true, err: '', sent: '' });
    const email = f.email.trim().toLowerCase();
    const { data, error } = await supabase.auth.signUp({
      email, password: f.password,
      options: {
        data: { full_name: f.full_name.trim(), phone: f.phone.trim(), whatsapp: f.phone.trim(), level: f.level },
        emailRedirectTo: `${window.location.origin}/login?confirmed=1&next=${encodeURIComponent(next)}`,
      },
    });
    if (error) { setSt({ busy: false, err: /registered|exists/i.test(error.message) ? 'An account with this email already exists. Please log in.' : error.message, sent: '' }); return; }
    if (!data.session) { setSt({ busy: false, err: '', sent: email }); return; } // email confirmation is on
    setSt({ busy: false, err: '', sent: '' });
    onDone && onDone();
  };
  if (st.sent) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <p role="status" style={okBox}>Account created. We sent a confirmation link to {st.sent}. Open it, then log in to continue.</p>
        <PkLink to={`/login?next=${encodeURIComponent(next)}`}>Go to log in</PkLink>
      </div>
    );
  }
  return (
    <form onSubmit={submit} noValidate style={{ display: 'flex', flexDirection: 'column', gap: '22px' }}>
      {plan ? <CourseSelect value={plan} settings={settings} money={money} /> : null}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '16px' }}>
        <TextField label="Full name *" type="text" value={f.full_name} onChange={set('full_name')} placeholder="e.g. Priya Sharma" autoComplete="name" error={tried && !ok.name} errorText="Please enter your full name." />
        <TextField label="Email (your login ID) *" type="email" value={f.email} onChange={set('email')} placeholder="you@example.com" autoComplete="email" error={tried && !ok.email} errorText="Please enter a valid email." />
        <TextField label="Phone (WhatsApp) *" type="tel" value={f.phone} onChange={set('phone')} placeholder="+1 416 000 0000" autoComplete="tel" error={tried && !ok.phone} errorText="Please enter your WhatsApp number." />
        <label style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontWeight: '700', fontSize: '14px' }}>Current French level
          <select value={f.level} onChange={set('level')} style={{ fontSize: '16px', fontWeight: '500', padding: '13px 14px', borderRadius: '12px', border: '1px solid #D4D9E4', background: '#F4F7FC' }}><option value="Beginner">Complete beginner</option><option value="A1">A1</option><option value="A2">A2</option><option value="B1">B1</option><option value="B2">B2</option></select>
        </label>
        <TextField label="Create password *" type={show ? 'text' : 'password'} value={f.password} onChange={set('password')} placeholder="At least 8 characters" autoComplete="new-password" error={tried && !ok.pw} errorText="Use at least 8 characters." />
        <TextField label="Confirm password *" type={show ? 'text' : 'password'} value={f.password2} onChange={set('password2')} placeholder="Type it again" autoComplete="new-password" error={tried && ok.pw && !ok.pw2} errorText="The passwords don't match." />
      </div>
      <CheckLine checked={show} onChange={setShow}>Show password</CheckLine>
      <p style={{ fontSize: '14px', color: '#5C677E', background: '#F1F4F9', borderRadius: '12px', padding: '12px 14px' }}>You'll log in to your student portal with this email and password. Already have an account? <PkLink to={`/login?next=${encodeURIComponent(next)}`}>Log in</PkLink></p>
      {st.err ? <p role="alert" style={alertP}>{st.err}</p> : null}
      <button type="submit" className="pk-cta" disabled={st.busy} style={{ ...cta, opacity: st.busy ? 0.7 : 1 }}>{st.busy ? 'Creating your account…' : ctaLabel}</button>
    </form>
  );
}

function Phase3({ settings }) {
  const { profile } = useAuth();
  const [f, setF] = useState({ full_name: profile?.full_name || '', email: profile?.email || '', whatsapp: profile?.whatsapp || profile?.phone || '', message: '' });
  const [step, setStep] = useState(0);
  const [tried, setTried] = useState(false);
  const [st, setSt] = useState({ busy: false, err: '' });
  useEffect(() => { if (profile) setF((x) => ({ ...x, full_name: x.full_name || profile.full_name, email: x.email || profile.email, whatsapp: x.whatsapp || profile.whatsapp || profile.phone })); }, [profile]);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const ok = { name: f.full_name.trim().length >= 2, email: isEmail(f.email), phone: digits(f.whatsapp).length >= 7 };
  const price = money(settings.price_p3_cents);
  const send = async () => {
    setSt({ busy: true, err: '' });
    const { error } = await supabase.from('inquiries').insert({ kind: 'phase3', interest: 'Phase 3 – 1:1 with Kohli', student_id: profile?.id ?? null, ...f });
    if (error) { setSt({ busy: false, err: /several|lot of/i.test(error.message) ? error.message : 'Sorry, the request could not be sent. Please try again.' }); return; }
    setSt({ busy: false, err: '' }); setStep(2); window.scrollTo(0, 0);
  };
  if (step === 2) {
    return (
      <SuccessCard>
        <h1 style={successH1}>Request received, {f.full_name.trim().split(' ')[0]}!</h1>
        <p style={successP}>Thank you for your interest in <b>Phase 3 — 1:1 session with Vaibhav Kohli</b>. Our team will contact you on WhatsApp ({f.whatsapp}) to set up your 1:1 sessions ({price} per session) and send a Stripe payment link.</p>
        <a href="/" onClick={(e) => { e.preventDefault(); navigate('/'); }} style={outlineBtn}>← Back to the website</a>
      </SuccessCard>
    );
  }
  return (
    <CheckoutFrame steps={['Account', 'Request', 'Done']} cur={step}
      title={step === 0 ? 'Create your student account' : 'Send your request'}
      intro={step === 0 ? `Send your details and your request. We will set up your 1:1 schedule (${price} per session).` : 'Check your details and send your request.'}>
      {step === 0 ? (
        <form noValidate onSubmit={(e) => { e.preventDefault(); setTried(true); if (ok.name && ok.email && ok.phone) { setTried(false); setStep(1); } }} style={{ display: 'flex', flexDirection: 'column', gap: '22px' }}>
          <CourseSelect value="p3" settings={settings} money={money} />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '16px' }}>
            <TextField label="Full name *" value={f.full_name} onChange={set('full_name')} placeholder="e.g. Priya Sharma" autoComplete="name" error={tried && !ok.name} errorText="Please enter your full name." />
            <TextField label="Email *" type="email" value={f.email} onChange={set('email')} placeholder="you@example.com" autoComplete="email" error={tried && !ok.email} errorText="Please enter a valid email." />
            <TextField label="Phone (WhatsApp) *" type="tel" value={f.whatsapp} onChange={set('whatsapp')} placeholder="+1 416 000 0000" autoComplete="tel" error={tried && !ok.phone} errorText="Please enter your WhatsApp number." />
          </div>
          <label style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontWeight: '700', fontSize: '14px' }}>When are you free? Your current level? (optional)
            <textarea value={f.message} onChange={set('message')} maxLength={4000} rows={3} style={{ fontSize: '16px', fontWeight: '500', padding: '13px 14px', borderRadius: '12px', border: '1px solid #D4D9E4', background: '#F4F7FC', resize: 'vertical' }} />
          </label>
          <button type="submit" className="pk-cta" style={cta}>Continue to your request</button>
        </form>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <Summary rows={[['COURSE', 'Phase 3 — 1:1 Session with Kohli'], ['STUDENT', `${f.full_name.trim()} · ${f.email.trim()}`, 600], ['PRICE', `${price} per session · pay later`, 800, '20px']]} />
          <div style={{ background: '#F1F4F9', border: '1px solid #D4D9E4', borderRadius: '16px', padding: '18px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
            <h2 style={{ fontSize: '22px' }}>Book your sessions</h2>
            <p style={{ color: '#415276' }}>Phase 3 is personal 1:1 coaching with Vaibhav Kohli at {price} per session. Send your request and we'll set up your session schedule on WhatsApp. You'll pay with Stripe after that.</p>
          </div>
          {st.err ? <p role="alert" style={alertP}>{st.err}</p> : null}
          <NavRow onBack={() => setStep(0)} onNext={send} busy={st.busy}>{st.busy ? 'Sending…' : 'Book my 1:1 sessions'}</NavRow>
          <p style={{ fontSize: '13px', color: '#5C677E', textAlign: 'center' }}>All prices are in Canadian dollars (CAD).</p>
        </div>
      )}
    </CheckoutFrame>
  );
}

export default function Enroll() {
  const rawPlan = useQueryParam('plan');
  const plan = ['p1', 'p2', 'p3'].includes(rawPlan) ? rawPlan : 'p1';
  const cancelled = useQueryParam('cancelled');
  const { user, profile, ready, isStaff } = useAuth();
  const s = useSettings();
  const [batch, setBatch] = useState('');
  const [step, setStep] = useState('slot');
  const [tried, setTried] = useState(false);
  const [st, setSt] = useState({ busy: false, err: '' });
  const info = PLAN_INFO[plan];
  const price = money(s[info.priceKey]);
  const next = `/enroll?plan=${plan}`;

  const data = useLoad(async () => {
    if (plan === 'p3' || !user) return null;
    const [batches, mine] = await Promise.all([
      supabase.rpc('public_batches').then(must),
      supabase.from('enrollments').select('*').eq('student_id', user.id).then(must),
    ]);
    return { batches: (batches || []).filter((b) => b.course === 'all' || b.course === plan), mine: mine || [] };
  }, [plan, user?.id]);
  useEffect(() => { setBatch(''); setStep('slot'); setTried(false); setSt({ busy: false, err: '' }); }, [plan]);

  if (plan === 'p3') return <Phase3 settings={s} />;
  const steps = ['Account', 'Class time', 'Payment', 'Portal'];
  const short = plan === 'p1' ? 'Phase 1 — Full Grammar Course (Basic → Advanced)' : 'Phase 2 — Non-Exam-Specific Practice';

  if (!ready) return <CheckoutFrame steps={steps} cur={0} title="Create your student account" intro=""><Loading /></CheckoutFrame>;
  if (!user) {
    return (
      <CheckoutFrame steps={steps} cur={0} title="Create your student account" intro={`Enroll in ${short}. Start with your account; you will use it to log in to your student portal.`}>
        <AccountForm plan={plan} settings={s} next={next} cta="Continue: choose your class time" />
      </CheckoutFrame>
    );
  }
  if (isStaff) {
    return <CheckoutFrame steps={steps} cur={0} title="Team account" intro=""><p style={warnBox}>You're logged in with a team account. Students enrol with their own account.</p></CheckoutFrame>;
  }
  if (!data.data) return <CheckoutFrame steps={steps} cur={1} title="Choose your class time" intro="">{data.error ? <p role="alert" style={warnBox}>{data.error}</p> : <Loading />}</CheckoutFrame>;
  const paid = data.data.mine.find((e) => e.plan === plan && e.status === 'paid');
  if (paid) {
    return (
      <CheckoutFrame steps={steps} cur={3} title="You're already enrolled" intro={`You have already paid for ${short}.`}>
        <button type="button" onClick={() => navigate('/portal')} style={cta}>Go to my student portal</button>
      </CheckoutFrame>
    );
  }
  const B = data.data.batches;
  const SB = B.find((b) => b.id === batch);
  const goPay = () => { if (SB && SB.seats_left > 0) { setStep('pay'); setTried(false); window.scrollTo(0, 0); } else { setTried(true); setBatch(''); } };
  const pay = async () => {
    if (!SB) { setStep('slot'); setTried(true); return; }
    setSt({ busy: true, err: '' });
    const { data: r, error } = await callFunction('create-checkout', { type: 'course', plan, batch_id: batch });
    if (error) { setSt({ busy: false, err: error.message }); data.reload(); return; }
    window.location.href = r.url;
  };
  const top = cancelled ? <p role="status" style={warnBox}>Payment cancelled. Nothing was charged. You can try again.</p> : null;

  if (step === 'pay' && SB) {
    return (
      <CheckoutFrame steps={steps} cur={2} top={top} title="Review and pay" intro="Check your order, then pay securely with Stripe. You go straight to your student portal after payment.">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <Summary rows={[['COURSE', short], ['CLASS TIME', `${SB.name} · ${batchTime(SB)} ET`], ['STUDENT', `${profile?.full_name || '—'} · ${profile?.email || user.email}`, 600], ['TOTAL', price, 800, '20px']]} />
          <StripeBox demo={false} />
          {st.err ? <p role="alert" style={alertP}>{st.err}</p> : null}
          <NavRow onBack={() => setStep('slot')} onNext={pay} busy={st.busy}>{st.busy ? 'Processing payment…' : `Pay ${price} with Stripe`}</NavRow>
          <p style={{ fontSize: '13px', color: '#5C677E', textAlign: 'center' }}>All prices are in Canadian dollars (CAD).</p>
        </div>
      </CheckoutFrame>
    );
  }
  return (
    <CheckoutFrame steps={steps} cur={1} top={top} title="Choose your class time" intro="Pick the live class time that suits you best. You will join your batch at this time on every class day.">
      <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '16px' }} role="radiogroup" aria-label="Class time">
          {B.map((b) => <BatchCard key={b.id} b={b} on={batch === b.id} onPick={() => { setBatch(b.id); setTried(false); }} timeLabel={batchTime(b)} icon={icon(b.start_time)} />)}
        </div>
        {!B.length ? <p role="alert" style={warnBox}>No batch is open for this course right now. Please message us on WhatsApp and we will add you to the next batch.</p> : null}
        {tried && !(SB && SB.seats_left > 0) ? <p role="alert" style={alertP}>Please choose a batch with free seats to continue.</p> : null}
        <div style={noteBox}>
          <span>• Each class is 2 hours, live on Zoom. Times are Eastern Time (Toronto).</span>
          <span>• Small batches only: seats left update as students enrol.</span>
          <span>• Need to switch later? Request a change from your student portal.</span>
        </div>
        <NavRow onBack={() => navigate('/')} backLabel="← Back" onNext={goPay}>Continue to payment</NavRow>
      </div>
    </CheckoutFrame>
  );
}
