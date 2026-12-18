import React, { useMemo, useState } from 'react';
import { supabase } from '../../lib/supabase.js';
import { useSettings } from '../../lib/settings.js';
import { useLoad, must } from '../../lib/useLoad.js';
import { addDays, fmtClock, fromMin, longDate, momentLabel, shortDate, toMin, todayIso, waLink, zoned, zonedToDate } from '../../lib/format.js';
import { Alert, Badge, Button, Card, ConfirmButton, Empty, Field, Flash, Loading, useFlash } from '../../components/ui.jsx';
import MonthCalendar from '../../components/MonthCalendar.jsx';
import { PageHead } from './shared.jsx';

const QUICK = [2, 3, 4, 6, 8, 10, 12, 15];
const STATUS = { paid: ['Paid', 'green'], pending: ['Paying…', 'amber'], done: ['Completed', 'blue'], cancelled: ['Cancelled', 'grey'] };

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

  return (
    <>
      <PageHead title="1:1 consultations" sub={`Open ${len}-minute slots date by date. Each date can have its own number of slots. Students book without an account.`} />
      <Flash msg={msg} />
      {!s.consult_zoom_link ? <Alert kind="warn">Add your consultation Zoom link in Settings so students see the Join button on their booking page.</Alert> : null}
      <div className="split cal-wide">
        <Card title="Open slots by date" className="cal-card">
          <MonthCalendar month={month} onMonth={setMonth} selected={day} onSelect={pickDay} minMonth={today.slice(0, 8) + '01'}
            info={(iso) => {
              const l = view.byDate[iso]; const past = iso < today;
              if (!l) return { disabled: past, label: `${longDate(iso)}, no slots`, tone: past ? 'grey' : 'none' };
              const free = l.filter(bookable).length; const booked = l.filter((x) => x.booking).length;
              return { disabled: past, tone: past ? 'grey' : free ? 'green' : 'red', sub: free ? `${free} open` : booked ? 'Full' : 'Closed', label: `${longDate(iso)}, ${l.length} slots, ${booked} booked, ${free} bookable` };
            }} />
        </Card>
        <Card title={day ? longDate(day) : 'Pick a date'} id="cplan">
          {!day ? <p className="muted">Tap a date on the calendar, then choose the first time and how many slots to open.</p> : (
            <>
              <p className="small" style={{ fontWeight: 700, color: 'var(--text)' }}>{daySlots.length ? `${daySlots.length} slots · ${daySlots.filter((x) => x.booking).length} booked · ${daySlots.filter(bookable).length} students can book now` : 'No slots on this date yet.'}</p>
              <div className="form-grid">
                <Field label="First slot starts at" type="time" step="300" value={start} onChange={(e) => setStart(e.target.value || '18:00')} />
                <div className="field"><span className="field-label">Number of slots</span>
                  <div className="row" style={{ flexWrap: 'nowrap' }}>
                    <button type="button" className="icon-btn" aria-label="One slot fewer" onClick={() => setCount(Math.max(1, n - 1))}>−</button>
                    <output aria-live="polite" style={{ flex: 1, minHeight: 44, display: 'flex', alignItems: 'center', justifyContent: 'center', border: '1px solid #8A93A8', borderRadius: 10, fontWeight: 800, fontSize: 18 }}>{n}</output>
                    <button type="button" className="icon-btn" aria-label="One slot more" onClick={() => setCount(Math.min(maxN, n + 1))}>+</button>
                  </div>
                </div>
              </div>
              <div className="chips">{QUICK.filter((x) => x <= maxN).map((x) => <button key={x} type="button" className={`btn btn-sm ${x === n ? 'btn-dark' : 'btn-outline'}`} aria-pressed={x === n ? 'true' : 'false'} aria-label={`${x} slots`} onClick={() => setCount(x)}>{x}</button>)}</div>
              <p className="summary small" style={{ fontWeight: 700 }}>{n} × {len} min from {fmtClock(start)} ET · times already open are skipped</p>
              <Button busy={busy} onClick={open} style={{ alignSelf: 'flex-start' }}>Open {n} slot{n > 1 ? 's' : ''} on {shortDate(day)}</Button>
              {daySlots.length ? (
                <>
                  <p style={{ fontWeight: 800 }}>Slots on this date</p>
                  <div className="chips">
                    {daySlots.map((x) => x.booking
                      ? <span key={x.id} className="chip is-booked">{fmtClock(x.time)} · {x.booking.full_name}</span>
                      : <span key={x.id} className="chip">{fmtClock(x.time)}{!bookable(x) ? ' · too soon' : ''}<button type="button" aria-label={`Remove ${fmtClock(x.time)}`} onClick={() => removeSlots([x.id])}>×</button></span>)}
                  </div>
                  <div className="row">
                    <Button variant="outline" size="sm" onClick={copyNext}>Copy these times to the next day</Button>
                    <ConfirmButton confirmText="Remove free slots" onConfirm={() => removeSlots(daySlots.filter((x) => !x.booking).map((x) => x.id))}>Remove free slots</ConfirmButton>
                  </div>
                </>
              ) : null}
            </>
          )}
        </Card>
      </div>
      <Card title="Upcoming dates with slots">
        {(() => {
          const ds = Object.keys(view.byDate).filter((iso) => iso >= today).sort();
          if (!ds.length) return <Empty title="No open dates yet">Tap a date on the calendar to open slots.</Empty>;
          return ds.map((iso) => {
            const l = view.byDate[iso]; const booked = l.filter((x) => x.booking).length; const free = l.filter(bookable).length;
            return (
              <div key={iso} className="row-between" style={{ borderTop: '1px solid var(--line-2)', paddingTop: 8 }}>
                <span style={{ minWidth: 0 }}><b>{shortDate(iso)}</b> <span className="muted small">· {fmtClock(l[0].time)} – {fmtClock(fromMin(toMin(l[l.length - 1].time) + l[l.length - 1].duration_min))} ET</span><span className="small" style={{ display: 'block', fontWeight: 700, color: 'var(--text)' }}>{l.length} slots · {free} bookable{booked ? ` · ${booked} booked` : ''}</span></span>
                <Button variant="outline" size="sm" aria-label={`Edit slots on ${longDate(iso)}`} onClick={() => { setMonth(iso.slice(0, 8) + '01'); pickDay(iso); document.getElementById('cplan')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}>Edit</Button>
              </div>
            );
          });
        })()}
      </Card>
      <Card title={`Upcoming bookings (${upcoming.length})`}>
        {upcoming.length ? upcoming.map((b) => (
          <div key={b.id} className="item">
            <div className="item-top"><div><p className="item-title">{b.full_name}</p><p className="item-sub">{momentLabel(b.starts_at)} · {b.email} · {b.phone}</p>{b.message ? <p className="small">“{b.message}”</p> : null}</div><Badge tone={STATUS[b.status][1]}>{STATUS[b.status][0]}</Badge></div>
            <div className="row">
              <a className="btn btn-outline btn-sm" href={waLink(b.whatsapp || b.phone)} target="_blank" rel="noopener noreferrer">WhatsApp</a>
              <a className="btn btn-outline btn-sm" href={`mailto:${b.email}`}>Email</a>
              <a className="btn btn-outline btn-sm" href={`/booking/${b.access_token}`} target="_blank" rel="noopener noreferrer">Booking page</a>
              {b.status === 'paid' ? <Button variant="outline" size="sm" onClick={() => setStatus(b, 'done')}>Mark completed</Button> : null}
              <ConfirmButton confirmText="Yes, cancel booking" onConfirm={() => setStatus(b, 'cancelled')}>Cancel</ConfirmButton>
            </div>
          </div>
        )) : <Empty title="No upcoming bookings" />}
      </Card>
      {past.length ? (
        <details className="module"><summary>Past and cancelled bookings ({past.length})</summary>
          <div className="module-body">{past.map((b) => <div key={b.id} className="row-between" style={{ borderTop: '1px solid var(--line-2)', paddingTop: 8 }}><span><b>{b.full_name}</b> · {momentLabel(b.starts_at)}</span><Badge tone={STATUS[b.status][1]}>{STATUS[b.status][0]}</Badge></div>)}</div>
        </details>
      ) : null}
    </>
  );
}
