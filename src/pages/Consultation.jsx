import React, { useMemo, useState } from 'react';
import { useQueryParam } from '../lib/router.jsx';
import { callFunction, supabase } from '../lib/supabase.js';
import { useAuth } from '../lib/auth.jsx';
import { useSettings } from '../lib/settings.js';
import { useLoad, must } from '../lib/useLoad.js';
import { digits, fmtClock, isEmail, localHint, longDate, money, todayIso, zoned } from '../lib/format.js';
import { Alert, Button, Check, Field, Loading, Steps } from '../components/ui.jsx';
import MonthCalendar from '../components/MonthCalendar.jsx';

export default function Consultation() {
  const cancelled = useQueryParam('cancelled');
  const { profile } = useAuth();
  const s = useSettings();
  const slots = useLoad(async () => must(await supabase.rpc('open_consult_slots')) || [], []);
  const byDate = useMemo(() => {
    const m = {};
    (slots.data || []).forEach((x) => { const z = zoned(x.starts_at); (m[z.date] = m[z.date] || []).push({ ...x, time: z.time }); });
    return m;
  }, [slots.data]);
  const dates = Object.keys(byDate).sort();
  const [month, setMonth] = useState(todayIso().slice(0, 8) + '01');
  const [day, setDay] = useState('');
  const [slot, setSlot] = useState(null);
  const [same, setSame] = useState(true);
  const [f, setF] = useState({ full_name: profile?.full_name || '', email: profile?.email || '', phone: profile?.phone || '', whatsapp: '', message: '' });
  const [errs, setErrs] = useState({});
  const [st, setSt] = useState({ busy: false, err: '' });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  const pick = (iso) => { setDay(iso); setSlot(null); setTimeout(() => document.getElementById('times')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50); };
  const pay = async (e) => {
    e.preventDefault();
    const x = {};
    if (!slot) x.slot = 'Pick a time';
    if (!f.full_name.trim()) x.full_name = 'Enter your name';
    if (!isEmail(f.email)) x.email = 'Enter a valid email';
    if (digits(f.phone).length < 7) x.phone = 'Enter a valid phone number';
    if (!same && digits(f.whatsapp).length < 7) x.whatsapp = 'Enter a valid WhatsApp number';
    setErrs(x);
    if (Object.keys(x).length) { setSt({ busy: false, err: x.slot ? 'Please pick a date and time first.' : '' }); return; }
    setSt({ busy: true, err: '' });
    const { data, error } = await callFunction('create-checkout', {
      type: 'consult', slot_id: slot.id, full_name: f.full_name, email: f.email, phone: f.phone,
      whatsapp: same ? f.phone : f.whatsapp, message: f.message,
    });
    if (error) { setSt({ busy: false, err: error.message }); setSlot(null); slots.reload(); return; }
    window.location.href = data.url;
  };

  return (
    <main className="page"><div className="wrap mid wide stack">
      <div className="stack">
        <p className="eyebrow">1:1 consultation</p>
        <h1 className="page-title">Book a 1:1 consultation with Vaibhav Kohli</h1>
        <p style={{ color: 'var(--text)' }}>{s.consult_length_min} minutes on Zoom · {money(s.price_consult_cents)} · No account needed. Pick a time, add your contact details and pay. You'll get a page with your Zoom button.</p>
      </div>
      <Steps steps={['Pick a time', 'Your details', 'Payment', 'Join on Zoom']} current={!slot ? 0 : 1} />
      {cancelled ? <Alert kind="warn">Payment cancelled. Nothing was charged. You can pick a time again.</Alert> : null}
      {slots.loading && !slots.data ? <Loading /> : slots.error ? <Alert kind="error">{slots.error}</Alert> : (
        <div className="split cal-wide">
          <div className="card cal-card">
            <h2 style={{ fontSize: 20 }}>1. Pick a day</h2>
            {dates.length ? (
              <MonthCalendar month={month} onMonth={setMonth} selected={day} onSelect={pick} minMonth={todayIso().slice(0, 8) + '01'}
                info={(iso) => byDate[iso] ? { sub: `${byDate[iso].length} free`, tone: 'green', label: `${longDate(iso)}, ${byDate[iso].length} times free` } : { disabled: true, label: `${longDate(iso)}, no times` }} />
            ) : <Alert kind="info">No consultation times are open right now. Please check back soon or send us a message.</Alert>}
            {dates.length ? <p className="muted small">Days in green have free times. Next free day: <b>{longDate(dates[0])}</b>{dates[0].slice(0, 7) !== month.slice(0, 7) ? <> · <button type="button" className="link" style={{ border: 0, background: 'none', padding: 0, cursor: 'pointer' }} onClick={() => { setMonth(dates[0].slice(0, 8) + '01'); pick(dates[0]); }}>show it</button></> : null}</p> : null}
          </div>
          <form className="card" onSubmit={pay} noValidate id="times">
            <h2 style={{ fontSize: 20 }}>2. Pick a time {day ? <span className="muted" style={{ fontSize: 15 }}>· {longDate(day)}</span> : null}</h2>
            {day ? (
              <div className="times">
                {byDate[day].map((x) => (
                  <button key={x.id} type="button" className="time-btn" aria-pressed={slot?.id === x.id ? 'true' : 'false'} onClick={() => setSlot(x)}>{fmtClock(x.time)}</button>
                ))}
              </div>
            ) : <p className="muted">Choose a green day on the calendar.</p>}
            {slot ? <p className="small" style={{ fontWeight: 700 }}>{longDate(day)} · {fmtClock(slot.time)} Toronto time{localHint(slot.starts_at) ? ` (${localHint(slot.starts_at)})` : ''}</p> : null}
            {errs.slot && !slot ? <span className="field-error">{errs.slot}</span> : null}
            <h2 style={{ fontSize: 20 }}>3. Your details</h2>
            <Field label="Full name" autoComplete="name" value={f.full_name} onChange={set('full_name')} error={errs.full_name} />
            <Field label="Email" type="email" autoComplete="email" value={f.email} onChange={set('email')} error={errs.email} hint="We send your booking link here." />
            <Field label="Phone number" type="tel" autoComplete="tel" value={f.phone} onChange={set('phone')} error={errs.phone} />
            <Check checked={same} onChange={setSame}>My WhatsApp number is the same</Check>
            {!same ? <Field label="WhatsApp number" type="tel" value={f.whatsapp} onChange={set('whatsapp')} error={errs.whatsapp} /> : null}
            <Field label="Anything we should know? (optional)" as="textarea" value={f.message} onChange={set('message')} maxLength={1000} />
            <Alert kind="error">{st.err}</Alert>
            <Button type="submit" size="lg" busy={st.busy}>Pay {money(s.price_consult_cents)} and book</Button>
            <p className="muted small">Secure payment via Stripe. After paying you'll see your booking page with the Zoom button.</p>
          </form>
        </div>
      )}
    </div></main>
  );
}
