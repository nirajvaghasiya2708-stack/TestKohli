import React, { useEffect, useState } from 'react';
import { Link } from '../lib/router.jsx';
import { supabase } from '../lib/supabase.js';
import { localHint, momentLabel } from '../lib/format.js';
import { Alert, Loading, Steps } from '../components/ui.jsx';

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

  let body;
  if (b === undefined) body = <Loading />;
  else if (err) body = <Alert kind="error">{err}</Alert>;
  else if (!b) body = <div className="auth-card"><h1>Booking not found</h1><p>Please check the link in your email.</p><Link to="/consultation" className="btn btn-dark">Book a consultation</Link></div>;
  else if (b.status === 'cancelled') body = <div className="auth-card"><h1>This booking was cancelled</h1><p>If you think this is a mistake, please contact us on WhatsApp.</p><Link to="/consultation" className="btn btn-dark">Book another time</Link></div>;
  else if (b.status === 'pending') body = <div className="auth-card"><h1>Confirming your payment…</h1><Loading label="This page updates by itself in a few seconds." />{tries >= 30 ? <Alert kind="warn">Still waiting for Stripe. If you paid, refresh this page in a minute.</Alert> : null}</div>;
  else {
    const start = new Date(b.starts_at).getTime();
    const end = start + b.duration_min * 60000;
    const openAt = start - 10 * 60000;
    const live = now >= openAt && now <= end + 30 * 60000;
    const over = now > end + 30 * 60000;
    body = (
      <div className="stack">
        <div className="zoom-card">
          <p className="eyebrow" style={{ color: '#A9C8F5' }}>{over ? 'Consultation finished' : 'Your 1:1 consultation is booked'}</p>
          <h1 style={{ fontSize: 'clamp(22px, 4vw, 30px)' }}>{momentLabel(b.starts_at)}</h1>
          <p className="muted">{b.duration_min} minutes on Zoom with Vaibhav Kohli{localHint(b.starts_at) ? ` · ${localHint(b.starts_at)}` : ''}</p>
          {!over && now < openAt ? <><p className="muted">Starts in</p><p className="countdown" aria-live="off">{left(start - now)}</p></> : null}
          {over ? <p>Thank you for joining! Ready for the next step? Enrol in the course any time.</p> : b.zoom_link ? (
            live ? <a className="btn btn-primary btn-lg" href={b.zoom_link} target="_blank" rel="noopener noreferrer">Join Zoom call</a>
              : <><button type="button" className="btn btn-white btn-lg" aria-disabled="true" disabled>Join Zoom call</button><p className="muted small">The Zoom button switches on 10 minutes before your time.</p></>
          ) : <p className="muted">Your Zoom link will appear here before the call.</p>}
        </div>
        <div className="card">
          <p><b>Name:</b> {b.full_name} · <b>Email:</b> {b.email}</p>
          <p className="muted small">Save this page (bookmark it). We also emailed you the link. Need to change the time? Message us on WhatsApp.</p>
          <div className="row">
            {!over ? <a className="btn btn-outline" href={ics(b)} download="french-with-kohli-consultation.ics">Add to my calendar</a> : null}
            {over ? <Link to="/enroll?plan=p1" className="btn btn-primary">See the course</Link> : null}
          </div>
        </div>
      </div>
    );
  }
  return <main className="page"><div className="wrap narrow stack">{b && b.status !== 'cancelled' ? <Steps steps={['Pick a time', 'Your details', 'Payment', 'Join on Zoom']} current={b.status === 'pending' ? 2 : 3} /> : null}{body}</div></main>;
}
