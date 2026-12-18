import React, { useEffect, useState } from 'react';
import { navigate } from '../lib/router.jsx';
import { supabase } from '../lib/supabase.js';
import { localHint, momentLabel } from '../lib/format.js';
import { CheckoutFrame, Loading, SuccessCard, cta, outlineBtn, redBtn, successH1, successP, warnBox } from './proto/checkout.jsx';

function ics(b) {
  const f = (d) => new Date(d).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const end = new Date(new Date(b.starts_at).getTime() + b.duration_min * 60000);
  const body = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//French with Kohli//EN', 'BEGIN:VEVENT', `UID:${b.id}@frenchwithkohli.com`, `DTSTAMP:${f(Date.now())}`,
    `DTSTART:${f(b.starts_at)}`, `DTEND:${f(end)}`, 'SUMMARY:1:1 consultation with Vaibhav Kohli', `DESCRIPTION:Join from your booking page: ${window.location.href}`, `URL:${window.location.href}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  return 'data:text/calendar;charset=utf-8,' + encodeURIComponent(body);
}
function left(ms) {
  if (ms <= 0) return '';
  const d = Math.floor(ms / 864e5), h = Math.floor((ms % 864e5) / 36e5), m = Math.floor((ms % 36e5) / 6e4), s = Math.floor((ms % 6e4) / 1e3);
  return d ? `${d}d ${h}h ${m}m` : h ? `${h}h ${m}m ${s}s` : `${m}m ${s}s`;
}

export default function Booking({ token }) {
  const [b, setB] = useState(undefined);
  const [err, setErr] = useState('');
  const [now, setNow] = useState(Date.now());
  const [tries, setTries] = useState(0);
  useEffect(() => {
    let alive = true;
    supabase.rpc('get_booking', { p_token: token }).then(({ data, error }) => {
      if (!alive) return;
      if (error) { setErr(/uuid/i.test(error.message) ? '' : error.message); setB(null); return; }
      setB(data || null);
      if (data?.status === 'pending' && tries < 30) setTimeout(() => alive && setTries((t) => t + 1), 3000);
    });
    return () => { alive = false; };
  }, [token, tries]);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);

  const steps = ['Your details', 'Pick a time', 'Payment', 'Done'];
  const go = (to) => (e) => { e.preventDefault(); navigate(to); };
  if (b === undefined) return <CheckoutFrame steps={steps} cur={2} title="Your consultation" intro=""><Loading /></CheckoutFrame>;
  if (err) return <CheckoutFrame steps={steps} cur={2} title="Your consultation" intro=""><p role="alert" style={warnBox}>{err}</p></CheckoutFrame>;
  if (!b) return <CheckoutFrame steps={steps} cur={0} title="Booking not found" intro="Please check the link in your email."><a href="/consultation" onClick={go('/consultation')} style={{ ...cta, textAlign: 'center', textDecoration: 'none' }}>Book a consultation</a></CheckoutFrame>;
  if (b.status === 'cancelled') return <CheckoutFrame steps={steps} cur={0} title="This booking was cancelled" intro="If you think this is a mistake, please contact us on WhatsApp."><a href="/consultation" onClick={go('/consultation')} style={{ ...cta, textAlign: 'center', textDecoration: 'none' }}>Book another time</a></CheckoutFrame>;
  if (b.status === 'pending') return <CheckoutFrame steps={steps} cur={2} title="Confirming your payment…" intro="This page updates by itself in a few seconds.">{tries >= 30 ? <p style={warnBox}>Still waiting for Stripe. If you paid, refresh this page in a minute.</p> : <Loading />}</CheckoutFrame>;
  const start = new Date(b.starts_at).getTime();
  const end = start + b.duration_min * 60000;
  const openAt = start - 10 * 60000;
  const live = now >= openAt && now <= end + 30 * 60000;
  const over = now > end + 30 * 60000;
  const first = (b.full_name || '').trim().split(' ')[0];
  // The prototype's "Consultation booked!" screen, plus the live countdown and the Zoom button that opens at the booking time.
  return (
    <SuccessCard>
      <h1 style={successH1}>{over ? `Thank you for joining, ${first}!` : `Consultation booked, ${first}!`}</h1>
      <p style={successP}>Your <b>1:1 consultation with Vaibhav Kohli</b> is paid. Stripe has emailed your receipt to <b>{b.email}</b>.</p>
      <div style={{ display: 'flex', alignItems: 'center', gap: '14px', background: '#EAF1FC', border: '1px solid #BED6F8', borderRadius: '16px', padding: '16px 18px' }}>
        <span aria-hidden="true" style={{ flex: '0 0 auto', width: '46px', height: '46px', borderRadius: '12px', background: '#0E2350', color: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '22px' }}>📅</span>
        <p style={{ minWidth: '0' }}><span style={{ display: 'block', fontSize: '12px', fontWeight: '800', letterSpacing: '.08em', color: '#2B4C8C' }}>YOUR CONSULTATION · ZOOM</span><b style={{ fontSize: '18px', overflowWrap: 'anywhere' }}>{momentLabel(b.starts_at)} ({b.duration_min} minutes)</b>{localHint(b.starts_at) ? <span style={{ display: 'block', fontSize: '13px', color: '#415276' }}>{localHint(b.starts_at)}</span> : null}</p>
      </div>
      {!over && now < openAt ? <p style={{ color: '#415276' }}>Starts in <b className="countdown" aria-live="off" style={{ color: '#0E2350', fontSize: '20px' }}>{left(start - now)}</b></p> : null}
      {over ? <a href="/enroll?plan=p1" onClick={go('/enroll?plan=p1')} style={redBtn}>See the course</a> : b.zoom_link ? (
        live ? <a href={b.zoom_link} target="_blank" rel="noopener noreferrer" style={{ ...redBtn, fontSize: '16px', padding: '14px 22px' }}>Join on Zoom now</a>
          : <><button type="button" disabled aria-disabled="true" style={{ ...redBtn, fontSize: '16px', padding: '14px 22px', opacity: 0.5, cursor: 'not-allowed' }}>Join on Zoom at your time</button><p style={{ fontSize: '13px', color: '#5C677E', marginTop: '-8px' }}>The Zoom button switches on 10 minutes before your time.</p></>
      ) : <p style={{ color: '#415276' }}>Your Zoom link will appear here before the call.</p>}
      <p style={{ color: '#415276' }}>We will also send the Zoom link and a reminder on WhatsApp. Need to change the time? Message us on WhatsApp at least 12 hours before. Bookmark this page: it's your booking page.</p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
        {!over ? <a href={ics(b)} download="french-with-kohli-consultation.ics" style={outlineBtn}>Add to my calendar</a> : null}
        <a href="/" onClick={go('/')} style={outlineBtn}>← Back to the website</a>
      </div>
    </SuccessCard>
  );
}
