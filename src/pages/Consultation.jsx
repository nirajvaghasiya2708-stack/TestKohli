// 1:1 consultation checkout (no account needed), in the approved prototype's design (Portal.dc.html → CHECKOUT, consult plan).
// Your details → Pick a time → Payment (Stripe) → Done (booking page with the Zoom button).
import React, { useMemo, useState } from 'react';
import { useQueryParam } from '../lib/router.jsx';
import { callFunction, supabase } from '../lib/supabase.js';
import { useAuth } from '../lib/auth.jsx';
import { useSettings } from '../lib/settings.js';
import { useLoad, must } from '../lib/useLoad.js';
import { addDays, addMinutes, digits, fmtClock, isEmail, localHint, longDate, money, todayIso, zoned } from '../lib/format.js';
import { CheckLine, CheckoutFrame, CourseSelect, Loading, NavRow, StripeBox, Summary, TextField, alertP, cta, noteBox, warnBox } from './proto/checkout.jsx';

export default function Consultation() {
  const cancelled = useQueryParam('cancelled');
  const { profile } = useAuth();
  const s = useSettings();
  const len = Number(s.consult_length_min) || 20;
  const price = money(s.price_consult_cents);
  const slots = useLoad(async () => must(await supabase.rpc('open_consult_slots')) || [], []);
  const byDate = useMemo(() => {
    const m = {};
    (slots.data || []).forEach((x) => { const z = zoned(x.starts_at); (m[z.date] = m[z.date] || []).push({ ...x, time: z.time }); });
    Object.values(m).forEach((l) => l.sort((a, b) => a.time.localeCompare(b.time)));
    return m;
  }, [slots.data]);
  const days = Object.keys(byDate).sort();
  const [step, setStep] = useState(0);
  const [day, setDay] = useState('');
  const [slot, setSlot] = useState(null);
  const [same, setSame] = useState(true);
  const [f, setF] = useState({ full_name: profile?.full_name || '', email: profile?.email || '', phone: profile?.phone || '', whatsapp: '', message: '' });
  const [tried, setTried] = useState(false);
  const [st, setSt] = useState({ busy: false, err: '' });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const ok = { name: f.full_name.trim().length >= 2, email: isEmail(f.email), phone: digits(f.phone).length >= 7, wa: same || digits(f.whatsapp).length >= 7 };
  const today = todayIso();
  const sameDay = (iso) => (iso === today ? 'Today' : iso === addDays(today, 1) ? 'Tomorrow' : '');
  const wd = (iso) => new Date(iso + 'T12:00:00').toLocaleDateString('en-CA', { weekday: 'short' });
  const dm = (iso) => new Date(iso + 'T12:00:00').toLocaleDateString('en-CA', { month: 'short', day: 'numeric' });
  const label = slot ? `${longDate(day)} · ${fmtClock(slot.time)} – ${fmtClock(addMinutes(slot.time, len))} ET` : '';
  const go = (n) => { setStep(n); setTried(false); window.scrollTo(0, 0); };

  const pay = async () => {
    if (!slot) { go(1); return; }
    setSt({ busy: true, err: '' });
    const { data, error } = await callFunction('create-checkout', {
      type: 'consult', slot_id: slot.id, full_name: f.full_name, email: f.email, phone: f.phone,
      whatsapp: same ? f.phone : f.whatsapp, message: f.message,
    });
    if (error) { setSt({ busy: false, err: error.message }); setSlot(null); slots.reload(); setStep(1); return; }
    window.location.href = data.url;
  };

  const steps = ['Your details', 'Pick a time', 'Payment', 'Done'];
  const top = cancelled ? <p role="status" style={warnBox}>Payment cancelled. Nothing was charged. You can pick a time again.</p> : null;

  if (step === 0) {
    return (
      <CheckoutFrame steps={steps} cur={0} top={top} title="Book your 1:1 consultation" intro={`Fill in your details, pick a free time with Vaibhav Kohli, then pay ${price} securely with Stripe. No account needed. Your consultation is on Zoom.`}>
        <form noValidate onSubmit={(e) => { e.preventDefault(); if (ok.name && ok.email && ok.phone && ok.wa) go(1); else setTried(true); }} style={{ display: 'flex', flexDirection: 'column', gap: '22px' }}>
          <CourseSelect value="consult" settings={s} money={money} />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '16px' }}>
            <TextField label="Full name *" value={f.full_name} onChange={set('full_name')} placeholder="e.g. Priya Sharma" autoComplete="name" error={tried && !ok.name} errorText="Please enter your full name." />
            <TextField label="Email *" type="email" value={f.email} onChange={set('email')} placeholder="you@example.com" autoComplete="email" error={tried && !ok.email} errorText="Please enter a valid email." />
            <TextField label="Phone *" type="tel" value={f.phone} onChange={set('phone')} placeholder="+1 416 000 0000" autoComplete="tel" error={tried && !ok.phone} errorText="Please enter your phone number." />
            {!same ? <TextField label="WhatsApp number *" type="tel" value={f.whatsapp} onChange={set('whatsapp')} placeholder="+1 416 000 0000" error={tried && !ok.wa} errorText="Please enter your WhatsApp number." /> : null}
          </div>
          <CheckLine checked={same} onChange={setSame}>My WhatsApp number is the same</CheckLine>
          <label style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontWeight: '700', fontSize: '14px' }}>Anything we should know? (optional)
            <textarea value={f.message} onChange={set('message')} maxLength={1000} rows={3} style={{ fontSize: '16px', fontWeight: '500', padding: '13px 14px', borderRadius: '12px', border: '1px solid #D4D9E4', background: '#F4F7FC', resize: 'vertical' }} />
          </label>
          <p style={{ fontSize: '14px', color: '#5C677E', background: '#F1F4F9', borderRadius: '12px', padding: '12px 14px' }}>We send your booking link and Zoom details to this email and WhatsApp.</p>
          <button type="submit" className="pk-cta" style={cta}>Continue: pick a time</button>
        </form>
      </CheckoutFrame>
    );
  }

  if (step === 2 && slot) {
    return (
      <CheckoutFrame steps={steps} cur={2} title="Review and pay" intro="Check your booking, then pay securely with Stripe. You get your booking page with the Zoom button right after payment.">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <Summary rows={[['COURSE', '1:1 Consultation with Kohli'], ['DATE & TIME', `${longDate(day)} · ${fmtClock(slot.time)} ET`], ['STUDENT', `${f.full_name.trim()} · ${f.email.trim()}`, 600], ['TOTAL', price, 800, '20px']]} />
          <StripeBox demo={false} />
          {st.err ? <p role="alert" style={alertP}>{st.err}</p> : null}
          <NavRow onBack={() => go(1)} onNext={pay} busy={st.busy}>{st.busy ? 'Processing payment…' : `Pay ${price} with Stripe`}</NavRow>
          <p style={{ fontSize: '13px', color: '#5C677E', textAlign: 'center' }}>All prices are in Canadian dollars (CAD).</p>
        </div>
      </CheckoutFrame>
    );
  }

  return (
    <CheckoutFrame steps={steps} cur={1} top={top} title="Pick a time for your consultation" intro={`Choose a free ${len}-minute time with Vaibhav Kohli on Zoom. All times are Eastern Time (Toronto).`}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <p style={{ fontWeight: '800', fontSize: '15px' }}>1. Choose a day</p>
          {slots.loading && !slots.data ? <Loading /> : slots.error ? <p role="alert" style={warnBox}>{slots.error}</p> : null}
          {slots.data && !days.length ? <p role="alert" style={warnBox}>No free times right now. Please message us on WhatsApp and we will find a time for you.</p> : null}
          <div className="pk-cdays" role="radiogroup" aria-label="Day" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(96px, 1fr))', gap: '8px' }}>
            {days.map((iso) => {
              const on = day === iso;
              return (
                <button key={iso} type="button" role="radio" aria-checked={on ? 'true' : 'false'} aria-disabled="false" aria-label={`${longDate(iso)}, ${byDate[iso].length} free`}
                  onClick={() => { setDay(iso); setSlot(null); setTried(false); setTimeout(() => { if (window.innerWidth < 900) document.getElementById('ctimes')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, 30); }}
                  className="pk-cday" style={{ cursor: 'pointer', minHeight: '70px', padding: '8px 6px', borderRadius: '14px', border: on ? '2px solid #0E2350' : '1px solid #C3CAD8', background: on ? '#0E2350' : '#FFFFFF', color: on ? '#FFFFFF' : '#0E2350', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '1px', font: 'inherit' }}>
                  <span style={{ fontSize: '12px', fontWeight: '800', letterSpacing: '.06em', textTransform: 'uppercase' }}>{sameDay(iso) || wd(iso)}</span>
                  <span style={{ fontSize: '17px', fontWeight: '800' }}>{dm(iso)}</span>
                  <span style={{ fontSize: '12px', fontWeight: '700', color: on ? '#A9C8F5' : '#1E7A3C' }}>{byDate[iso].length} free</span>
                </button>
              );
            })}
          </div>
        </div>
        {day && byDate[day] ? (
          <div id="ctimes" style={{ display: 'flex', flexDirection: 'column', gap: '10px', scrollMarginTop: '20px' }}>
            <p style={{ fontWeight: '800', fontSize: '15px' }}>2. Choose a time on {longDate(day)} <span style={{ color: '#5C677E', fontWeight: '600' }}>(Eastern Time)</span></p>
            <div role="radiogroup" aria-label="Time" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(112px, 1fr))', gap: '8px' }}>
              {byDate[day].map((x) => {
                const on = slot?.id === x.id;
                return <button key={x.id} type="button" role="radio" aria-checked={on ? 'true' : 'false'} onClick={() => { setSlot(x); setTried(false); }} className="pk-ctime" style={{ cursor: 'pointer', minHeight: '48px', borderRadius: '12px', border: on ? '2px solid #C92636' : '1px solid #C3CAD8', background: on ? '#C92636' : '#FFFFFF', color: on ? '#FFFFFF' : '#0E2350', font: 'inherit', fontWeight: '800', fontSize: '16px' }}>{fmtClock(x.time)}</button>;
              })}
            </div>
          </div>
        ) : null}
        {slot ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', background: '#EAF1FC', border: '1px solid #BED6F8', borderRadius: '14px', padding: '14px 16px' }}>
            <span aria-hidden="true" style={{ flex: '0 0 auto', width: '38px', height: '38px', borderRadius: '50%', background: '#0E2350', color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px' }}>✓</span>
            <p style={{ minWidth: '0' }}><span style={{ display: 'block', fontSize: '12px', fontWeight: '800', letterSpacing: '.08em', color: '#2B4C8C' }}>YOUR CONSULTATION · {len} MIN ON ZOOM</span><b style={{ fontSize: '16px', overflowWrap: 'anywhere' }}>{label}</b>{localHint(slot.starts_at) ? <span style={{ display: 'block', fontSize: '13px', color: '#415276' }}>{localHint(slot.starts_at)}</span> : null}</p>
          </div>
        ) : null}
        {st.err ? <p role="alert" style={alertP}>{st.err}</p> : null}
        {tried && !slot ? <p role="alert" style={alertP}>Please choose a day and a time to continue.</p> : null}
        <div style={noteBox}>
          <span>• Your time is reserved as soon as you pay.</span>
          <span>• The Zoom link is shown after payment and sent on WhatsApp.</span>
          <span>• Need to change it? Message us on WhatsApp at least 12 hours before.</span>
        </div>
        <NavRow onBack={() => go(0)} onNext={() => { if (slot) { setSt({ busy: false, err: '' }); go(2); } else setTried(true); }}>Continue to payment</NavRow>
      </div>
    </CheckoutFrame>
  );
}
