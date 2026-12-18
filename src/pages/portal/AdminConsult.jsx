import React, { useMemo, useState } from 'react';
import { supabase } from '../../lib/supabase.js';
import { useSettings } from '../../lib/settings.js';
import { useLoad, must } from '../../lib/useLoad.js';
import { addDays, addMinutes as addMinutesTo, fmtClock, fromMin, longDate, momentLabel, money, shortDate, toMin, todayIso, waLink, zoned, zonedToDate } from '../../lib/format.js';
import { Alert, Loading, useFlash } from '../../components/ui.jsx';

const QUICK = [2, 3, 4, 6, 8, 10, 12, 15];

export default function AdminConsult() {
  const s = useSettings();
  const len = Number(s.consult_length_min) || 20;
  const notice = Number(s.consult_notice_hours) || 0;
  const today = todayIso();
  const [month, setMonth] = useState(today.slice(0, 8) + '01');
  const [day, setDay] = useState('');
  const [start, setStart] = useState('18:00');
  const [count, setCount] = useState(6);
  const [busy, setBusy] = useState(false);
  const [msg, flash] = useFlash();
  const d = useLoad(async () => {
    const since = new Date(Date.now() - 45 * 864e5).toISOString();
    const [slots, bookings] = await Promise.all([
      supabase.from('consult_slots').select('*').gte('starts_at', since).order('starts_at').then(must),
      supabase.from('consult_bookings').select('*').gte('starts_at', since).order('starts_at').then(must),
    ]);
    return { slots: slots || [], bookings: bookings || [] };
  }, []);
  const view = useMemo(() => {
    const byDate = {};
    const active = new Map();
    (d.data?.bookings || []).forEach((b) => {
      if (b.slot_id && (b.status === 'paid' || b.status === 'done' || (b.status === 'pending' && Date.now() - new Date(b.created_at).getTime() < 30 * 60e3))) active.set(b.slot_id, b);
    });
    (d.data?.slots || []).forEach((x) => { const z = zoned(x.starts_at); (byDate[z.date] = byDate[z.date] || []).push({ ...x, time: z.time, booking: active.get(x.id) }); });
    return { byDate };
  }, [d.data]);
  if (d.loading && !d.data) return <Loading />;
  if (d.error) return <Alert kind="error">{d.error}</Alert>;

  const daySlots = day ? (view.byDate[day] || []) : [];
  const maxN = Math.max(1, Math.floor((24 * 60 - toMin(start)) / len));
  const n = Math.min(count, maxN);
  const bookable = (x) => !x.booking && new Date(x.starts_at).getTime() > Date.now() + notice * 3600e3;
  const pickDay = (iso) => {
    setDay(iso);
    const ex = view.byDate[iso];
    if (ex?.length) setStart(fromMin(Math.min(24 * 60 - len, toMin(ex[ex.length - 1].time) + len)));
  };

  const open = async () => {
    if (!day) return;
    setBusy(true);
    const have = new Set(daySlots.map((x) => x.time));
    const rows = []; let skipped = 0;
    for (let t = toMin(start); rows.length < n && t + len <= 24 * 60; t += len) {
      const hhmm = fromMin(t);
      const when = zonedToDate(day, hhmm);
      if (have.has(hhmm) || when.getTime() <= Date.now()) { skipped++; continue; }
      rows.push({ starts_at: when.toISOString(), duration_min: len });
    }
    if (!rows.length) { setBusy(false); return flash('error', 'No new times fit. Pick an earlier start time or another day.'); }
    const { error } = await supabase.from('consult_slots').upsert(rows, { onConflict: 'starts_at' });
    setBusy(false);
    if (error) return flash('error', error.message);
    const last = toMin(zoned(rows[rows.length - 1].starts_at).time) + len;
    setStart(fromMin(Math.min(24 * 60 - len, last)));
    flash('success', `Opened ${rows.length} slot${rows.length > 1 ? 's' : ''} on ${longDate(day)} (${fmtClock(zoned(rows[0].starts_at).time)} – ${fmtClock(fromMin(last))} ET)${skipped ? `, skipping ${skipped} already open or passed` : ''}.`);
    d.reload();
  };
  const removeSlots = async (ids) => {
    const { error } = await supabase.from('consult_slots').delete().in('id', ids);
    if (error) return flash('error', error.message);
    flash('success', ids.length > 1 ? 'Free slots removed.' : 'Slot removed.'); d.reload();
  };
  const copyNext = async () => {
    const nx = addDays(day, 1);
    const rows = daySlots.map((x) => ({ starts_at: zonedToDate(nx, x.time).toISOString(), duration_min: x.duration_min }));
    const { error } = await supabase.from('consult_slots').upsert(rows, { onConflict: 'starts_at' });
    if (error) return flash('error', error.message);
    setDay(nx); setMonth(nx.slice(0, 8) + '01'); flash('success', `Copied ${rows.length} times to ${longDate(nx)}.`); d.reload();
  };
  const setStatus = async (b, status) => {
    const { error } = await supabase.from('consult_bookings').update({ status }).eq('id', b.id);
    if (error) return flash('error', error.message);
    flash('success', status === 'cancelled' ? 'Booking cancelled. That time is free again (refund in Stripe if needed).' : 'Marked as completed.'); d.reload();
  };

  const upcoming = d.data.bookings.filter((b) => (b.status === 'paid' || b.status === 'pending') && new Date(b.starts_at).getTime() > Date.now() - 2 * 3600e3);
  const past = d.data.bookings.filter((b) => !upcoming.includes(b) && b.status !== 'pending').reverse().slice(0, 30);

  const card = { background: '#FFFFFF', border: '1px solid #D4D9E4', borderRadius: '20px', padding: 'clamp(14px, 3vw, 22px)', display: 'flex', flexDirection: 'column', gap: '12px', minWidth: '0' };
  const ob = { cursor: 'pointer', background: '#FFFFFF', color: '#0E2350', border: '1px solid #C3CAD8', fontWeight: '800', padding: '10px 14px', borderRadius: '10px', minHeight: '44px', textDecoration: 'none', display: 'inline-flex', alignItems: 'center' };
  const chip = (st) => ({ paid: ['UPCOMING', '#EAF1FC', '#2B4C8C'], pending: ['PAYING…', '#FFF4E0', '#8A4B00'], done: ['COMPLETED', '#E6F4EA', '#1E7A3C'], cancelled: ['CANCELLED', '#FBEAEB', '#A81E2C'], missed: ['PAST', '#F1F4F9', '#415276'] }[st]);
  const bLabel = (b) => `${momentLabel(b.starts_at)} – ${fmtClock(addMinutesTo(zoned(b.starts_at).time, b.duration_min))} ET`;
  const free7 = Object.entries(view.byDate).filter(([iso]) => iso >= today && iso < addDays(today, 7)).reduce((n2, [, l]) => n2 + l.filter(bookable).length, 0);
  const [y, m] = month.slice(0, 7).split('-').map(Number);
  const lead = new Date(y, m - 1, 1).getDay(); const daysIn = new Date(y, m, 0).getDate();
  const cells = [];
  for (let i = 0; i < lead; i++) cells.push(null);
  for (let dd = 1; dd <= daysIn; dd++) cells.push(`${y}-${String(m).padStart(2, '0')}-${String(dd).padStart(2, '0')}`);
  const shiftM = (k) => { const x = new Date(y, m - 1 + k, 1); setMonth(`${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-01`); };
  const prevDis = month.slice(0, 7) <= today.slice(0, 7);
  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      <p style={{ color: '#415276' }}>Students book a {money(s.price_consult_cents)} consultation from the "Book 1:1 consultation" button, without an account. They only see the free times you set here, and a booked time disappears for everyone else.</p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '10px' }}>
        {[['UPCOMING', upcoming.filter((b) => b.status === 'paid').length], ['FREE NEXT 7 DAYS', free7], ['COMPLETED', d.data.bookings.filter((b) => b.status === 'done').length]].map(([k, v]) => <div key={k} style={{ background: '#FFFFFF', border: '1px solid #D4D9E4', borderRadius: '16px', padding: '14px 16px' }}><p className="pk-tinyup" style={{ fontSize: '12px', fontWeight: '800', color: '#5C677E', letterSpacing: '.06em' }}>{k}</p><p style={{ fontSize: '28px', fontWeight: '800' }}>{v}</p></div>)}
      </div>
      {msg ? <p role={msg.kind === 'error' ? 'alert' : 'status'} className={`alert alert-${msg.kind}`} style={{ color: msg.kind === 'error' ? '#B3261E' : '#1E7A3C', fontWeight: '700', background: 'none', padding: 0 }}>{msg.text}</p> : null}
      {!s.consult_zoom_link ? <p style={{ background: '#FFF4E0', color: '#8A4B00', fontWeight: '700', borderRadius: '12px', padding: '12px 14px' }}>Add your consultation Zoom link in Booking settings below so students see the Join button on their booking page.</p> : null}

      <div style={card}>
        <h2 style={{ fontSize: '22px' }}>Upcoming bookings</h2>
        {!upcoming.length ? <p style={{ color: '#5C677E' }}>No upcoming consultations yet.</p> : null}
        {upcoming.map((b) => { const c = chip(b.status); return (
          <div key={b.id} className="pk-crow" data-name={b.full_name} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '10px 16px', border: '1px solid #E2E6EE', borderRadius: '14px', padding: '12px 14px', background: '#F7F9FC' }}>
            <div style={{ flex: '1 1 260px', minWidth: '0' }}>
              <p style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}><span style={{ fontSize: '11px', fontWeight: '800', letterSpacing: '.06em', padding: '3px 8px', borderRadius: '999px', background: c[1], color: c[2] }}>{c[0]}</span></p>
              <p style={{ fontWeight: '800', fontSize: '16px', marginTop: '4px', overflowWrap: 'anywhere' }}>{bLabel(b)}</p>
              <p style={{ color: '#415276', fontSize: '14px', overflowWrap: 'anywhere' }}><b style={{ color: '#0E2350' }}>{b.full_name}</b> · {b.email} · {b.phone}</p>
              {b.message ? <p style={{ color: '#415276', fontSize: '14px', overflowWrap: 'anywhere' }}>“{b.message}”</p> : null}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              <a href={waLink(b.whatsapp || b.phone)} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp ${b.full_name}`} style={ob}>WhatsApp</a>
              <a href={`mailto:${b.email}`} aria-label={`Email ${b.full_name}`} style={ob}>Email</a>
              <a href={`/booking/${b.access_token}`} target="_blank" rel="noopener noreferrer" style={ob}>Booking page</a>
              {b.status === 'paid' ? <button type="button" onClick={() => setStatus(b, 'done')} style={{ ...ob, background: '#0E2350', color: '#FFFFFF', border: '1px solid #0E2350' }}>Mark completed</button> : null}
              <button type="button" onClick={() => { if (window.confirm(`Cancel ${b.full_name}'s booking? The time becomes free again. Refund in Stripe if needed.`)) setStatus(b, 'cancelled'); }} style={{ ...ob, color: '#A81E2C' }}>Cancel booking</button>
            </div>
          </div>
        ); })}
        {past.length ? (
          <details style={{ borderTop: '1px solid #E2E6EE', paddingTop: '10px' }}>
            <summary style={{ cursor: 'pointer', fontWeight: '800', color: '#2B4C8C', minHeight: '44px', display: 'flex', alignItems: 'center' }}>Past and cancelled bookings</summary>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '8px' }}>
              {past.map((b) => { const c = chip(b.status === 'paid' ? 'missed' : b.status); return (
                <div key={b.id} style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px 14px', border: '1px solid #E2E6EE', borderRadius: '12px', padding: '10px 12px' }}>
                  <span style={{ fontSize: '11px', fontWeight: '800', letterSpacing: '.06em', padding: '3px 8px', borderRadius: '999px', background: c[1], color: c[2] }}>{c[0]}</span>
                  <p style={{ flex: '1 1 240px', minWidth: '0', fontSize: '14px', overflowWrap: 'anywhere' }}><b>{bLabel(b)}</b> · {b.full_name} · {b.phone}</p>
                  {b.status === 'paid' ? <button type="button" onClick={() => setStatus(b, 'done')} style={ob}>Mark completed</button> : null}
                </div>
              ); })}
            </div>
          </details>
        ) : null}
      </div>

      <div className="pk-plan" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.15fr) minmax(0, 1fr)', gap: '18px', alignItems: 'start' }}>
        <div className="pk-plancard" style={{ background: '#FFFFFF', border: '2px solid #0E2350', borderRadius: '20px', padding: 'clamp(12px, 3vw, 22px)', display: 'flex', flexDirection: 'column', gap: '12px', minWidth: '0' }}>
          <h2 style={{ fontSize: '22px' }}>Open consultation slots by date</h2>
          <p style={{ color: '#5C677E', fontSize: '14px' }}>Tap a date, then choose a start time and how many {len}-minute slots to open. Every date can have its own number, so busy class days can have fewer slots.</p>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
            <button type="button" onClick={() => !prevDis && shiftM(-1)} aria-label="Previous month" aria-disabled={prevDis ? 'true' : 'false'} style={{ cursor: prevDis ? 'not-allowed' : 'pointer', opacity: prevDis ? 0.4 : 1, width: '44px', height: '44px', borderRadius: '10px', border: '1px solid #C3CAD8', background: '#FFFFFF', color: '#0E2350', fontSize: '20px', fontWeight: '800' }}>‹</button>
            <p style={{ fontWeight: '800', fontSize: '18px' }}>{new Date(y, m - 1, 1).toLocaleDateString('en-CA', { month: 'long', year: 'numeric' })}</p>
            <button type="button" onClick={() => shiftM(1)} aria-label="Next month" style={{ cursor: 'pointer', width: '44px', height: '44px', borderRadius: '10px', border: '1px solid #C3CAD8', background: '#FFFFFF', color: '#0E2350', fontSize: '20px', fontWeight: '800' }}>›</button>
          </div>
          <div className="pk-plangrid" aria-hidden="true" style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: '4px', textAlign: 'center', fontSize: '12px', fontWeight: '800', color: '#5C677E', letterSpacing: '0.04em' }}>{['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'].map((w) => <span key={w}>{w}</span>)}</div>
          <div className="pk-plangrid" style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: '4px' }}>
            {cells.map((iso, i) => {
              if (!iso) return <span key={'b' + i} aria-hidden="true" />;
              const l = view.byDate[iso]; const pastDay = iso < today; const sel = iso === day; const isToday = iso === today;
              const free = l ? l.filter(bookable).length : 0; const booked = l ? l.filter((x) => x.booking).length : 0;
              const has = !!(l && l.length);
              return (
                <button key={iso} type="button" className="pk-pday cal-day" onClick={() => !pastDay && pickDay(iso)} aria-label={`${longDate(iso)}, ${l ? `${l.length} slots, ${booked} booked, ${free} bookable` : 'no slots'}`} aria-pressed={sel ? 'true' : 'false'} aria-disabled={pastDay ? 'true' : 'false'}
                  style={{ cursor: pastDay ? 'not-allowed' : 'pointer', minWidth: '0', width: '100%', minHeight: '54px', padding: '4px 1px', borderRadius: '10px', border: sel ? '2px solid #0E2350' : isToday ? '2px solid #2B4C8C' : has ? '1px solid #BFE3CB' : '1px solid #D4D9E4', background: sel ? '#0E2350' : pastDay ? '#F1F4F9' : has ? '#E6F4EA' : '#FFFFFF', color: sel ? '#FFFFFF' : pastDay ? '#5C677E' : '#0E2350', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '1px', font: 'inherit' }}>
                  <span style={{ fontWeight: '800', fontSize: '15px' }}>{Number(iso.slice(8))}</span>
                  {has ? <span className="pk-pdsub" style={{ fontSize: '11px', fontWeight: '800', color: sel ? '#A9C8F5' : free ? '#1E7A3C' : '#A81E2C' }}>{free ? `${free} open` : booked ? 'Full' : 'Closed'}</span> : null}
                </button>
              );
            })}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 14px', fontSize: '12px', color: '#415276', fontWeight: '700' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}><i style={{ width: '12px', height: '12px', borderRadius: '4px', background: '#E6F4EA', border: '1px solid #BFE3CB' }} />Has open slots</span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}><i style={{ width: '12px', height: '12px', borderRadius: '4px', background: '#FFFFFF', border: '1px solid #D4D9E4' }} />No slots</span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}><i style={{ width: '12px', height: '12px', borderRadius: '4px', background: '#FFFFFF', border: '2px solid #2B4C8C' }} />Today</span>
          </div>
        </div>

        <div id="cplan" style={{ ...card, gap: '14px', scrollMarginTop: '16px' }}>
          {!day ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', alignItems: 'flex-start' }}><p style={{ fontSize: '13px', fontWeight: '800', color: '#2B4C8C', letterSpacing: '0.06em' }}>STEP 1</p><h3 style={{ fontSize: '22px' }}>Pick a date on the calendar</h3><p style={{ color: '#5C677E' }}>Then choose the start time and the number of slots for that day.</p></div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              <div><p style={{ fontSize: '13px', fontWeight: '800', color: '#2B4C8C', letterSpacing: '0.06em' }}>SELECTED DATE</p><h3 style={{ fontSize: '22px' }}>{longDate(day)}</h3><p style={{ color: '#415276', fontSize: '14px', fontWeight: '700' }}>{daySlots.length ? `${daySlots.length} slots · ${daySlots.filter((x) => x.booking).length} booked · ${daySlots.filter(bookable).length} students can book now` : 'No slots on this date yet.'}</p></div>
              <div className="pk-planrow" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: '12px' }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontWeight: '800', minWidth: '0' }}>First slot starts at<input type="time" step="300" value={start} onChange={(e) => setStart(e.target.value || '18:00')} style={{ fontSize: '16px', padding: '10px 12px', borderRadius: '10px', border: '1px solid #8A93A8', background: '#FFFFFF', color: '#0E2350', fontFamily: 'inherit' }} /></label>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', minWidth: '0' }}><span id="pk-nlab" style={{ fontWeight: '800' }}>Number of slots</span>
                  <div style={{ display: 'flex', alignItems: 'stretch', gap: '6px' }}>
                    <button type="button" onClick={() => setCount(Math.max(1, n - 1))} aria-label="One slot fewer" style={{ cursor: 'pointer', flex: '0 0 44px', height: '44px', borderRadius: '10px', border: '1px solid #C3CAD8', background: '#FFFFFF', color: '#0E2350', fontSize: '22px', fontWeight: '800' }}>−</button>
                    <output aria-live="polite" aria-labelledby="pk-nlab" style={{ flex: '1 1 auto', minWidth: '0', height: '44px', boxSizing: 'border-box', display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: '10px', border: '1px solid #8A93A8', background: '#FFFFFF', fontSize: '18px', fontWeight: '800' }}>{n}</output>
                    <button type="button" onClick={() => setCount(Math.min(maxN, n + 1))} aria-label="One slot more" style={{ cursor: 'pointer', flex: '0 0 44px', height: '44px', borderRadius: '10px', border: '1px solid #C3CAD8', background: '#FFFFFF', color: '#0E2350', fontSize: '22px', fontWeight: '800' }}>+</button>
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}><span style={{ fontWeight: '800', fontSize: '14px' }}>Quick pick</span><div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>{QUICK.filter((x) => x <= maxN).map((x) => <button key={x} type="button" onClick={() => setCount(x)} aria-pressed={x === n ? 'true' : 'false'} aria-label={`${x} slots`} style={{ cursor: 'pointer', minWidth: '44px', minHeight: '44px', borderRadius: '10px', border: `1px solid ${x === n ? '#0E2350' : '#C3CAD8'}`, background: x === n ? '#0E2350' : '#FFFFFF', color: x === n ? '#FFFFFF' : '#0E2350', fontWeight: '800' }}>{x}</button>)}</div></div>
              <p style={{ background: '#F7F9FC', borderRadius: '10px', padding: '10px 12px', fontWeight: '700', color: '#415276' }}>{n} × {len} min from {fmtClock(start)} ET · times already open are skipped</p>
              <div><button type="button" onClick={open} disabled={busy} style={{ cursor: 'pointer', border: '0', background: '#C92636', color: '#FFFFFF', fontWeight: '800', padding: '12px 20px', borderRadius: '12px', opacity: busy ? 0.7 : 1 }}>Open {n} slot{n > 1 ? 's' : ''} on {shortDate(day)}</button></div>
              {daySlots.length ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', borderTop: '1px solid #E2E6EE', paddingTop: '12px' }}>
                  <p style={{ fontWeight: '800' }}>Slots on this date</p>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                    {daySlots.map((x) => (x.booking
                      ? <span key={x.id} className="chip" style={{ display: 'inline-flex', alignItems: 'center', minHeight: '44px', background: '#FBEAEB', color: '#A81E2C', borderRadius: '999px', padding: '0 14px', fontWeight: '800', fontSize: '14px' }}>{fmtClock(x.time)} · booked by {x.booking.full_name}</span>
                      : <span key={x.id} className="chip" style={{ display: 'inline-flex', alignItems: 'center', gap: '2px', background: bookable(x) ? '#E6F4EA' : '#F1F4F9', color: bookable(x) ? '#1E7A3C' : '#415276', borderRadius: '999px', padding: '0 0 0 12px', fontWeight: '800', fontSize: '14px' }}>{fmtClock(x.time)}{!bookable(x) ? ' · too soon' : ''}<button type="button" onClick={() => removeSlots([x.id])} aria-label={`Remove ${fmtClock(x.time)}`} style={{ cursor: 'pointer', width: '44px', height: '44px', border: 0, background: 'transparent', color: 'inherit', fontSize: '18px', fontWeight: '800' }}>×</button></span>))}
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                    <button type="button" onClick={copyNext} style={ob}>Copy these times to the next day</button>
                    <button type="button" onClick={() => { if (window.confirm('Remove all free slots on this date?')) removeSlots(daySlots.filter((x) => !x.booking).map((x) => x.id)); }} style={{ ...ob, color: '#A81E2C' }}>Remove free slots</button>
                  </div>
                  <p style={{ color: '#5C677E', fontSize: '13px' }}>Booked slots can't be removed here. Cancel the booking first in Upcoming bookings.</p>
                </div>
              ) : null}
            </div>
          )}
        </div>
      </div>

      <div className="pk-cgrid" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.4fr) minmax(0, 1fr)', gap: '18px', alignItems: 'start' }}>
        <div style={card}>
          <h2 style={{ fontSize: '22px' }}>Upcoming dates with slots</h2>
          {(() => {
            const ds = Object.keys(view.byDate).filter((iso) => iso >= today).sort();
            if (!ds.length) return <p style={{ color: '#5C677E' }}>No open dates yet. Pick a date on the calendar to open slots.</p>;
            return ds.map((iso) => {
              const l = view.byDate[iso]; const booked = l.filter((x) => x.booking).length; const free = l.filter(bookable).length;
              return (
                <div key={iso} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', borderTop: '1px solid #E2E6EE', paddingTop: '8px' }}>
                  <span style={{ minWidth: 0 }}><b>{shortDate(iso)}</b> <span style={{ color: '#5C677E', fontSize: '13px' }}>· {fmtClock(l[0].time)} – {fmtClock(fromMin(toMin(l[l.length - 1].time) + l[l.length - 1].duration_min))} ET</span><span style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#415276' }}>{l.length} slots · {free} bookable{booked ? <span style={{ color: '#A81E2C' }}> · {booked} booked</span> : null}</span></span>
                  <button type="button" aria-label={`Edit slots on ${longDate(iso)}`} onClick={() => { setMonth(iso.slice(0, 8) + '01'); pickDay(iso); document.getElementById('cplan')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }} style={ob}>Edit</button>
                </div>
              );
            });
          })()}
        </div>
        <BookingSettings s={s} />
      </div>
    </section>
  );
}

function BookingSettings({ s }) {
  const [f, setF] = useState({ len: String(Number(s.consult_length_min) || 20), notice: String(Number(s.consult_notice_hours) || 0), zoom: s.consult_zoom_link || '' });
  const [st, setSt] = useState({ busy: false, text: '', ok: true });
  const sel = { fontSize: '16px', fontWeight: '700', padding: '10px 12px', borderRadius: '10px', border: '1px solid #8A93A8', background: '#FFFFFF', color: '#0E2350', fontFamily: 'inherit' };
  const lb = { display: 'flex', flexDirection: 'column', gap: '6px', fontWeight: '800' };
  const save = async () => {
    if (f.zoom.trim() && !/^https:\/\//.test(f.zoom.trim())) { setSt({ busy: false, text: 'The Zoom link should start with https://', ok: false }); return; }
    setSt({ busy: true, text: '', ok: true });
    const { error } = await supabase.from('settings').upsert([
      { key: 'consult_length_min', value: Number(f.len), is_public: true }, { key: 'consult_notice_hours', value: Number(f.notice), is_public: true },
      { key: 'consult_zoom_link', value: f.zoom.trim(), is_public: false },
    ], { onConflict: 'key' });
    setSt({ busy: false, text: error ? error.message : 'Booking settings saved.', ok: !error });
  };
  return (
    <div style={{ background: '#FFFFFF', border: '1px solid #D4D9E4', borderRadius: '20px', padding: 'clamp(14px, 3vw, 22px)', display: 'flex', flexDirection: 'column', gap: '12px', minWidth: '0' }}>
      <h2 style={{ fontSize: '22px' }}>Booking settings</h2>
      <label style={lb}>Consultation length<select value={f.len} onChange={(e) => setF({ ...f, len: e.target.value })} style={sel}>{[15, 20, 30, 45, 60].map((x) => <option key={x} value={x}>{x} minutes</option>)}</select></label>
      <label style={lb}>Minimum notice<select value={f.notice} onChange={(e) => setF({ ...f, notice: e.target.value })} style={sel}>{[0, 1, 2, 3, 6, 12, 24, 48].map((x) => <option key={x} value={x}>{x ? `${x} hour${x > 1 ? 's' : ''}` : 'No minimum'}</option>)}</select></label>
      <label style={lb}>Zoom link for consultations<input type="url" value={f.zoom} onChange={(e) => setF({ ...f, zoom: e.target.value })} placeholder="https://us02web.zoom.us/j/…" style={{ ...sel, fontWeight: '500' }} /></label>
      <p style={{ color: '#5C677E', fontSize: '13px' }}>Students see this link on their booking page after they pay.</p>
      <button type="button" onClick={save} disabled={st.busy} style={{ cursor: 'pointer', alignSelf: 'flex-start', border: '0', background: '#C92636', color: '#FFFFFF', fontWeight: '800', padding: '12px 20px', borderRadius: '12px', opacity: st.busy ? 0.7 : 1 }}>{st.busy ? 'Saving…' : 'Save booking settings'}</button>
      {st.text ? <p role={st.ok ? 'status' : 'alert'} style={{ color: st.ok ? '#1E7A3C' : '#B3261E', fontWeight: '700' }}>{st.text}</p> : null}
    </div>
  );
}
